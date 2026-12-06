// Isolated preview synthetic fixture verification runner.
// Connects ONLY to the exact preview origin over HTTPS with redirect:'error' (no credentialed redirects).
// Never prints tokens, Authorization headers, or database URLs to stdout/stderr.
// Usage:
//   TG_SYNTHETIC_FIXTURE_TOKEN=... node scripts/verify-synthetic-fixture.mjs https://<exact-preview-origin>
import {redactSecrets,redactWallet} from '../src/synthetic-fixture.mjs';

function assertExactHttpsOrigin(rawOrigin){
 if(typeof rawOrigin!=='string'||!rawOrigin)throw Error('Provide the exact HTTPS preview origin.');
 const base=new URL(rawOrigin);
 if(base.protocol!=='https:'||base.username||base.password||base.origin!==rawOrigin){
  throw Error('Expected an exact HTTPS preview origin with no path, query, fragment, or credentials.');
 }
 return base.origin;
}

function assertStepIsolation(stepName,payload){
 if(!payload?.isolation||payload.isolation.leastPrivilegeVerified!==true||payload.isolation.isSuperuser!==false||payload.isolation.bypassRls!==false){
  throw Error(`${stepName} failed least-privilege DB isolation attestation`);
 }
 if(!payload?.devOrgProof||payload.devOrgProof.devOrgUnchanged!==true){
  throw Error(`${stepName} failed shared development organization unchanged proof`);
 }
}

export async function runSyntheticFixtureVerification({origin,token,fetcher=fetch,payrollUsd=10000,env=process.env}={}){
 const exactOrigin=assertExactHttpsOrigin(origin);
 if(typeof token!=='string'||token.length<32){
  throw Error('Set TG_SYNTHETIC_FIXTURE_TOKEN (or PREVIEW_ACCESS_TOKEN) with at least 32 characters.');
 }
 const secretEnv={...env,TG_SYNTHETIC_FIXTURE_TOKEN:token};

 async function req(pathname,{method='GET',auth=true,body}={}){
  const url=new URL(pathname,exactOrigin);
  if(url.origin!==exactOrigin)throw Error('Refused cross-origin fixture request');
  const headers={'Content-Type':'application/json'};
  if(auth)headers.Authorization='Bearer '+token;
  const res=await fetcher(url,{
   method,
   headers,
   body:body!==undefined?JSON.stringify(body):undefined,
   redirect:'error',
   signal:AbortSignal.timeout(90_000)
  });
  let json=null;
  try{json=await res.json();}catch{}
  return {status:res.status,ok:res.ok,cacheControl:res.headers?.get?.('cache-control')??null,json};
 }

 const evidence={
  executedAtUtc:new Date().toISOString(),
  targetOrigin:exactOrigin,
  dataClass:'isolated_preview_server_generated_synthetic_fixture',
  steps:{}
 };

 // 1. Unauthenticated request must fail closed (401)
 const unauth=await req('/api/synthetic-fixture',{method:'POST',auth:false,body:{action:'enable'}});
 evidence.steps.authGuard={status:unauth.status,cacheControl:unauth.cacheControl};
 if(unauth.status!==401){
  throw Error(`Expected 401 on unauthenticated fixture request, got HTTP ${unauth.status}`);
 }

 let fixtureId=null;
 let wallet=null;
 let expectedIdentity=null;
 let runError=null;
 let cleanupError=null;

 try{
  // 2. Enable server-generated synthetic fixture in isolated DB
  const enabled=await req('/api/synthetic-fixture',{method:'POST',body:{action:'enable',payrollUsd}});
  if(!enabled.ok||!enabled.json?.fixtureId||!enabled.json?.wallet){
   throw Error(`Fixture enable failed: HTTP ${enabled.status} ${redactSecrets(enabled.json?.reason||enabled.json?.error||'',secretEnv)}`);
  }
  assertStepIsolation('enable',enabled.json);
  fixtureId=enabled.json.fixtureId;
  wallet=enabled.json.wallet;
  expectedIdentity={
   database:enabled.json.isolation.database,
   role:enabled.json.isolation.role,
   endpoint:enabled.json.isolation.endpoint,
   neonBranchId:enabled.json.isolation.neonBranchId??null
  };
  evidence.fixtureId=fixtureId;
  evidence.syntheticWalletRedacted=redactWallet(wallet);
  evidence.steps.enable={
   status:enabled.status,
   enabled:enabled.json.enabled===true,
   isolation:enabled.json.isolation??null,
   devOrgUnchanged:enabled.json.devOrgProof?.devOrgUnchanged===true
  };

  // 3. First due tick: processed === 1, persisted observation, PAYROLL_COVERAGE alert, opened history
  const tick1=await req('/api/synthetic-fixture',{method:'POST',body:{action:'tick',fixtureId,wallet,expectedIdentity}});
  const s1=tick1.json?.state;
  const t1=tick1.json?.tick;
  const hasPayrollCoverage=(s1?.alerts??[]).some(a=>a.code==='PAYROLL_COVERAGE');
  const hasOpenedPayroll=(s1?.history??[]).some(e=>e.type==='opened'&&e.alert?.code==='PAYROLL_COVERAGE');
  evidence.steps.tick1={
   status:tick1.status,
   processed:t1?.processed??null,
   events:t1?.events??null,
   present:s1?.present??null,
   observationsCount:s1?.observationsCount??null,
   latestObservedAt:s1?.latestObservedAt??null,
   alertCodes:(s1?.alerts??[]).map(a=>`${a.code}:${a.severity}`),
   historyCount:(s1?.history??[]).length,
   isolationAttested:tick1.json?.isolation?.leastPrivilegeVerified===true,
   devOrgUnchanged:tick1.json?.devOrgProof?.devOrgUnchanged===true
  };
  if(!tick1.ok||t1?.processed!==1||!(t1?.events>=1)||!s1?.present||s1.wallet!==wallet||!(s1.observationsCount>=1)||!s1.latestObservedAt||!hasPayrollCoverage||!hasOpenedPayroll){
   throw Error('Tick #1 failed persistence/alert assertions');
  }
  assertStepIsolation('tick1',tick1.json);

  // 4. Immediate second tick: atomic schedule lock => processed === 0
  const tick2=await req('/api/synthetic-fixture',{method:'POST',body:{action:'tick',fixtureId,wallet,expectedIdentity}});
  evidence.steps.tick2ImmediateLock={
   status:tick2.status,
   processed:tick2.json?.tick?.processed??null,
   events:tick2.json?.tick?.events??null,
   isolationAttested:tick2.json?.isolation?.leastPrivilegeVerified===true,
   devOrgUnchanged:tick2.json?.devOrgProof?.devOrgUnchanged===true
  };
  if(!tick2.ok||tick2.json?.tick?.processed!==0){
   throw Error(`Immediate tick #2 expected processed:0, got ${tick2.json?.tick?.processed}`);
  }
  assertStepIsolation('tick2',tick2.json);

  // 5. Re-due + third tick: processed === 1, events === 0, updated observedAt, same history count
  const reDue=await req('/api/synthetic-fixture',{method:'POST',body:{action:'re_due',fixtureId,wallet,expectedIdentity}});
  if(!reDue.ok||reDue.json?.reDue!==true){
   throw Error(`Fixture re-due failed: HTTP ${reDue.status}`);
  }
  assertStepIsolation('re_due',reDue.json);
  const tick3=await req('/api/synthetic-fixture',{method:'POST',body:{action:'tick',fixtureId,wallet,expectedIdentity}});
  const s3=tick3.json?.state;
  const t3=tick3.json?.tick;
  const observedAtUpdated=Boolean(s3?.latestObservedAt&&s3.latestObservedAt!==s1.latestObservedAt);
  const historyUnchanged=(s3?.history??[]).length===(s1?.history??[]).length;
  evidence.steps.tick3ReDueDedup={
   status:tick3.status,
   processed:t3?.processed??null,
   events:t3?.events??null,
   observationsCount:s3?.observationsCount??null,
   latestObservedAt:s3?.latestObservedAt??null,
   observedAtUpdated,
   historyCount:(s3?.history??[]).length,
   historyUnchanged,
   isolationAttested:tick3.json?.isolation?.leastPrivilegeVerified===true,
   devOrgUnchanged:tick3.json?.devOrgProof?.devOrgUnchanged===true
  };
  if(!tick3.ok||t3?.processed!==1||t3?.events!==0||!observedAtUpdated||!historyUnchanged||!(s3?.observationsCount>s1.observationsCount)){
   throw Error('Tick #3 failed dedup/updated-observation assertions');
  }
  assertStepIsolation('tick3',tick3.json);
 }catch(err){
  runError=err;
 }finally{
  if(fixtureId&&wallet){
   try{
    const cleanup=await req('/api/synthetic-fixture',{method:'POST',body:{action:'cleanup',fixtureId,wallet,expectedIdentity}});
    const readback=await req(`/api/synthetic-fixture?fixtureId=${encodeURIComponent(fixtureId)}&wallet=${encodeURIComponent(wallet)}`,{method:'GET'});
    const rbState=readback.json?.state;
    const fullyAbsent=Boolean(
     readback.ok&&
     rbState?.fullyAbsent===true&&
     rbState?.walletPresent===false&&
     rbState?.organizationPresent===false&&
     rbState?.observationsCount===0&&
     rbState?.alertsCount===0&&
     rbState?.eventsCount===0
    );
    evidence.steps.cleanup={
     status:cleanup.status,
     ok:cleanup.ok,
     deletedCount:cleanup.json?.deletedCount??null,
     deletedWalletsCount:cleanup.json?.deletedWalletsCount??null,
     deletedOrganizationsCount:cleanup.json?.deletedOrganizationsCount??null,
     deletedObservationsCount:cleanup.json?.deletedObservationsCount??null,
     deletedEventsCount:cleanup.json?.deletedEventsCount??null,
     deletedWalletRedacted:cleanup.json?.deletedWallet?redactWallet(cleanup.json.deletedWallet):null,
     readbackStatus:readback.status,
     presentAfterCleanup:rbState?.walletPresent??'unknown',
     organizationPresentAfterCleanup:rbState?.organizationPresent??'unknown',
     observationsRemaining:rbState?.observationsCount??'unknown',
     alertsRemaining:rbState?.alertsCount??'unknown',
     eventsRemaining:rbState?.eventsCount??'unknown',
     fullyAbsent,
     isolationAttested:cleanup.json?.isolation?.leastPrivilegeVerified===true,
     devOrgUnchanged:cleanup.json?.devOrgProof?.devOrgUnchanged===true,
     failureEvidence:cleanup.json?.cleanupFailed?cleanup.json.evidence:null
    };
    if(!cleanup.ok||cleanup.json?.deletedWalletsCount!==1||cleanup.json?.deletedOrganizationsCount!==1||cleanup.json?.fullyAbsent!==true||!fullyAbsent){
     cleanupError=Error('Fixture cleanup failed or residual fixture data remained after cleanup');
    }else{
     assertStepIsolation('cleanup',cleanup.json);
    }
   }catch(err){
    evidence.steps.cleanup={
     ok:false,
     cleanupFailed:true,
     failureEvidence:{
      fixtureId,
      walletRedacted:redactWallet(wallet),
      reason:redactSecrets(err?.message||'Cleanup request failed',secretEnv),
      at:new Date().toISOString()
     }
    };
    cleanupError=err;
   }
  }
 }

 if(runError||cleanupError){
  const combined=Error(redactSecrets(
   [runError?.message,cleanupError?.message].filter(Boolean).join(' | '),
   secretEnv
  ));
  combined.evidence=evidence;
  throw combined;
 }

 return evidence;
}

if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const rawOrigin=process.argv[2];
 const token=process.env.TG_SYNTHETIC_FIXTURE_TOKEN||process.env.PREVIEW_ACCESS_TOKEN;
 runSyntheticFixtureVerification({origin:rawOrigin,token})
  .then(evidence=>{
   console.log(JSON.stringify(evidence,null,2));
  })
  .catch(err=>{
   if(err?.evidence)console.error(JSON.stringify(err.evidence,null,2));
   console.error(redactSecrets(err?.message||'Synthetic fixture verification failed',process.env));
   process.exit(1);
  });
}
