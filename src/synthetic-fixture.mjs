// Isolated preview-only synthetic verification fixture.
// Never writes to production or the shared development organization.
import {createHash,randomUUID} from 'node:crypto';
import {authorized,validPolicyBody} from './hosted-auth.mjs';
import {connectDatabase,databaseStore} from './database.mjs';
import {evaluate} from './risk.mjs';
import {monitorOnce} from './monitor.mjs';
import {explainScan} from './agent.mjs';
import {isAddress as isSolanaAddress,USDC_MINT} from './solana.mjs';

export const FIXTURE_PREFIX='TG synthetic verification ';
export const DEV_ORG_ID='913efac1-22f1-4b39-aee8-ac6515d35f15';

const UUID_V4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BASE58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const NO_STORE_HEADERS={'Cache-Control':'no-store'};

function jsonResponse(body,status=200){
 return Response.json(body,{status,headers:NO_STORE_HEADERS});
}

function base58Encode(bytes){
 let n=BigInt('0x'+Buffer.from(bytes).toString('hex'));
 let out='';
 while(n>0n){out=BASE58[Number(n%58n)]+out;n/=58n;}
 for(const b of bytes){if(b!==0)break;out='1'+out;}
 return out;
}

export function deriveSyntheticWallet(fixtureId){
 if(typeof fixtureId!=='string'||fixtureId.toLowerCase()===DEV_ORG_ID||!UUID_V4.test(fixtureId)){
  throw Error('Invalid fixture identity');
 }
 const hash=createHash('sha256').update('tg-synthetic-fixture-v1:'+fixtureId.toLowerCase()).digest();
 const bytes=Buffer.alloc(32);
 // Fixed synthetic marker bytes (\0TGS) + deterministic hash ensure valid 32-byte base58
 // address bound to fixtureId that never accepts arbitrary real wallets.
 bytes[0]=0x00;bytes[1]=0x54;bytes[2]=0x47;bytes[3]=0x53;
 hash.copy(bytes,4,0,28);
 return base58Encode(bytes);
}

export function isSyntheticFixtureWallet(fixtureId,wallet){
 if(typeof fixtureId!=='string'||typeof wallet!=='string')return false;
 if(fixtureId.toLowerCase()===DEV_ORG_ID||!UUID_V4.test(fixtureId))return false;
 return wallet===deriveSyntheticWallet(fixtureId)&&isSolanaAddress(wallet);
}

export function generateFixtureIdentity(){
 let fixtureId=randomUUID();
 while(fixtureId.toLowerCase()===DEV_ORG_ID)fixtureId=randomUUID();
 const wallet=deriveSyntheticWallet(fixtureId);
 return {fixtureId,organizationId:fixtureId,organizationName:FIXTURE_PREFIX+fixtureId,wallet};
}

export function redactWallet(wallet){
 if(typeof wallet!=='string'||wallet.length<8)return '[redacted]';
 return wallet.slice(0,4)+'...'+wallet.slice(-4)+' (synthetic)';
}

export function redactSecrets(text,env={}){
 let out=String(text??'');
 out=out.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi,'[REDACTED_DB_URL]');
 out=out.replace(/Bearer\s+\S+/gi,'Bearer [REDACTED]');
 for(const key of ['TG_SYNTHETIC_FIXTURE_TOKEN','PREVIEW_ACCESS_TOKEN','TG_SYNTHETIC_DATABASE_URL','DATABASE_URL','DEMO_ACCESS_TOKEN','CRON_SECRET','COINGECKO_API_KEY','GROQ_API_KEY','OPENAI_API_KEY']){
  const val=env?.[key];
  if(typeof val==='string'&&val.length>=8)out=out.replaceAll(val,'[REDACTED]');
 }
 return out;
}

function isExactHttpsOrigin(value){
 if(typeof value!=='string'||!value.startsWith('https://'))return false;
 try{
  const u=new URL(value);
  return u.protocol==='https:'&&!u.username&&!u.password&&u.origin===value;
 }catch{return false;}
}

export function fixtureContext({env,origin,fixtureId,wallet,isAddress}){
 if(env?.VERCEL_ENV!=='preview'||env?.TG_SYNTHETIC_FIXTURE_ENABLED!=='1')throw Error('Isolated preview required');
 if(!isExactHttpsOrigin(origin)||origin!==env.TG_SYNTHETIC_ORIGIN)throw Error('Exact preview origin required');
 if(!env.TG_SYNTHETIC_DATABASE_URL||!env.DATABASE_URL||env.TG_SYNTHETIC_DATABASE_URL===env.DATABASE_URL)throw Error('Separate fixture database required');
 // A different connection URL alone does not prove isolation: operator must verify Neon branch/role separately.
 const validator=typeof isAddress==='function'?isAddress:(w=>isSyntheticFixtureWallet(fixtureId,w));
 if(typeof fixtureId!=='string'||fixtureId.toLowerCase()===DEV_ORG_ID||!UUID_V4.test(fixtureId)||!validator(wallet)){
  throw Error('Invalid fixture identity');
 }
 return {fixtureId,organizationId:fixtureId,organizationName:FIXTURE_PREFIX+fixtureId,wallet};
}

export async function verifyFixtureDatabaseIsolation(sql,ctx,{expectedDatabase,expectedRole}={}){
 if(!ctx?.organizationId||ctx.organizationId.toLowerCase()===DEV_ORG_ID)throw Error('Invalid fixture identity');
 const rows=await sql.query(
  `SELECT current_database() AS database_name,
          current_user AS role_name,
          current_setting('search_path', true) AS search_path,
          rolsuper AS is_superuser,
          rolbypassrls AS bypass_rls
   FROM pg_roles
   WHERE rolname = current_user`,
  []
 );
 const row=rows?.[0];
 if(!row||typeof row.database_name!=='string'||typeof row.role_name!=='string'){
  throw Error('Unable to attest fixture database isolation');
 }
 if(row.is_superuser===true)throw Error('Fixture database role must be non-superuser');
 if(expectedDatabase&&row.database_name!==expectedDatabase)throw Error('Fixture database mismatch');
 if(expectedRole&&row.role_name!==expectedRole)throw Error('Fixture role mismatch');
 const devCheck=await sql.query(
  'SELECT count(*)::int AS count FROM organizations WHERE id=$1 AND name LIKE $2',
  [DEV_ORG_ID,FIXTURE_PREFIX+'%']
 );
 if(Number(devCheck?.[0]?.count??0)>0)throw Error('Development organization name matches fixture prefix');
 return {
  database:row.database_name,
  role:row.role_name,
  searchPath:row.search_path??null,
  isSuperuser:false,
  bypassRls:Boolean(row.bypass_rls),
  devOrgId:DEV_ORG_ID,
  devOrgUntouched:true
 };
}

export async function enableFixture(sql,ctx,policy){
 const {organizationId:id,organizationName:name,wallet}=ctx;
 await sql.transaction([
  sql.query('INSERT INTO organizations(id,name) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',[id,name]),
  sql.query('INSERT INTO monitored_wallets(organization_id,address,policy,enabled,next_scan_at) SELECT id,$3,$4::jsonb,true,now() FROM organizations WHERE id=$1 AND name=$2 ON CONFLICT(organization_id,address) DO UPDATE SET policy=EXCLUDED.policy,enabled=true,next_scan_at=now()',[id,name,wallet,JSON.stringify(policy)])
 ]);
}

export async function reDueFixture(sql,ctx){
 return sql.query(
  'UPDATE monitored_wallets w SET enabled=true,next_scan_at=now() FROM organizations o WHERE w.organization_id=o.id AND o.id=$1 AND o.name=$2 AND w.address=$3 RETURNING w.address,w.next_scan_at',
  [ctx.organizationId,ctx.organizationName,ctx.wallet]
 );
}

export async function claimFixture(sql,ctx){
 return sql.query(`WITH due AS (
 SELECT w.id FROM monitored_wallets w JOIN organizations o ON o.id=w.organization_id
 WHERE o.id=$1 AND o.name=$2 AND w.address=$3 AND w.enabled AND w.next_scan_at<=now()
 FOR UPDATE OF w SKIP LOCKED
 ) UPDATE monitored_wallets w SET next_scan_at=now()+make_interval(secs=>GREATEST(w.interval_seconds,300)) FROM due WHERE w.id=due.id RETURNING w.address,w.policy`,[ctx.organizationId,ctx.organizationName,ctx.wallet]);
}

export async function cleanupFixture(sql,ctx){
 return sql.query(
  'DELETE FROM monitored_wallets w USING organizations o WHERE w.organization_id=o.id AND o.id=$1 AND o.name=$2 AND w.address=$3 RETURNING w.address',
  [ctx.organizationId,ctx.organizationName,ctx.wallet]
 );
}

export async function readFixtureState(sql,ctx,{storeFactory=databaseStore}={}){
 const wallets=await sql.query(
  'SELECT w.address,w.policy,w.enabled,w.next_scan_at FROM monitored_wallets w JOIN organizations o ON o.id=w.organization_id WHERE o.id=$1 AND o.name=$2 AND w.address=$3 LIMIT 1',
  [ctx.organizationId,ctx.organizationName,ctx.wallet]
 );
 if(!wallets.length){
  return {
   present:false,
   wallet:ctx.wallet,
   organizationId:ctx.organizationId,
   observationsCount:0,
   latestObservedAt:null,
   alerts:[],
   history:[],
   briefSource:null
  };
 }
 const countRows=await sql.query(
  'SELECT count(*)::int AS count FROM scans s JOIN monitored_wallets w ON w.id=s.wallet_id JOIN organizations o ON o.id=w.organization_id WHERE o.id=$1 AND o.name=$2 AND w.address=$3',
  [ctx.organizationId,ctx.organizationName,ctx.wallet]
 );
 const store=storeFactory(sql,{organizationId:ctx.organizationId,organizationName:ctx.organizationName});
 const last=await store.load(ctx.wallet);
 return {
  present:true,
  wallet:wallets[0].address,
  organizationId:ctx.organizationId,
  enabled:Boolean(wallets[0].enabled),
  nextScanAt:wallets[0].next_scan_at??null,
  policy:wallets[0].policy,
  observationsCount:Number(countRows?.[0]?.count??(last?1:0)),
  latestObservedAt:last?.at??null,
  alerts:last?.alerts??[],
  history:last?.history??[],
  briefSource:last?.brief?.source??null
 };
}

function defaultSyntheticScanner(now){
 return async (_wallet,policy)=>({
  ...evaluate([
   {id:'native-sol',symbol:'SOL',units:0,availableUnits:0,priceUsd:150,shock:0.25,payrollEligible:false},
   {id:USDC_MINT,symbol:'USDC',units:0,availableUnits:0,priceUsd:1,shock:0.15,payrollEligible:true}
  ],policy),
  sources:['Synthetic isolated fixture (zero-fund wallet)'],
  observedAt:now()
 });
}

export async function runFixtureTick(sql,ctx,{scanFn,now=()=>new Date().toISOString(),explain=scan=>explainScan(scan,{key:null}),storeFactory=databaseStore}={}){
 const rows=await claimFixture(sql,ctx);
 if(!rows.length){
  return {processed:0,events:0,wallet:ctx.wallet,organizationId:ctx.organizationId};
 }
 const row=rows[0];
 const store=storeFactory(sql,{organizationId:ctx.organizationId,organizationName:ctx.organizationName});
 const previous=await store.load(row.address);
 const tickNow=()=>{
  const candidate=now();
  if(previous?.at&&candidate===previous.at){
   const ms=Date.parse(candidate);
   if(Number.isFinite(ms))return new Date(ms+1).toISOString();
  }
  return candidate;
 };
 const scan=scanFn
  ?await scanFn({wallet:row.address,policy:row.policy,previous,now:tickNow})
  :await monitorOnce({
    wallet:row.address,
    policy:row.policy,
    previous,
    now:tickNow,
    scanner:defaultSyntheticScanner(tickNow),
    liquidity:async()=>({results:[],alerts:[],note:'Synthetic isolated fixture: zero-fund wallet has no pool exposure.'})
   });
 if(previous?.at&&scan.at===previous.at){
  const ms=Date.parse(scan.at);
  if(Number.isFinite(ms))scan.at=new Date(ms+1).toISOString();
 }
 scan.brief=scan.events.length||!previous?.brief?await explain(scan):previous.brief;
 await store.save(row.address,scan,row.policy);
 return {
  processed:1,
  events:scan.events.length,
  observedAt:scan.at,
  alerts:scan.alerts,
  wallet:row.address,
  organizationId:ctx.organizationId
 };
}

function fixtureAuthOk(req,env){
 const secret=env?.TG_SYNTHETIC_FIXTURE_TOKEN||env?.PREVIEW_ACCESS_TOKEN;
 const authHeader=req.headers.get('authorization');
 if(authorized(authHeader,secret))return true;
 const altHeader=req.headers.get('x-synthetic-fixture-token');
 if(typeof altHeader==='string'&&altHeader.length>0&&authorized('Bearer '+altHeader,secret))return true;
 return false;
}

function preflightRequest(req,env){
 if(env?.VERCEL_ENV!=='preview'||env?.TG_SYNTHETIC_FIXTURE_ENABLED!=='1'){
  return {error:jsonResponse({error:'Not found'},404)};
 }
 let reqOrigin;
 try{reqOrigin=new URL(req.url).origin;}catch{return {error:jsonResponse({error:'Forbidden origin'},403)};}
 const originHeader=req.headers.get('origin');
 if(!isExactHttpsOrigin(env.TG_SYNTHETIC_ORIGIN)||reqOrigin!==env.TG_SYNTHETIC_ORIGIN||(originHeader&&originHeader!==env.TG_SYNTHETIC_ORIGIN)){
  return {error:jsonResponse({error:'Forbidden origin'},403)};
 }
 if(!env.TG_SYNTHETIC_DATABASE_URL||!env.DATABASE_URL||env.TG_SYNTHETIC_DATABASE_URL===env.DATABASE_URL){
  return {error:jsonResponse({error:'Isolated fixture database not configured'},503)};
 }
 if(!fixtureAuthOk(req,env)){
  return {error:jsonResponse({error:'Unauthorized'},401)};
 }
 return {origin:reqOrigin};
}

export async function handleFixtureGet(req,{env=process.env,connectSql=connectDatabase,storeFactory=databaseStore}={}){
 const pre=preflightRequest(req,env);
 if(pre.error)return pre.error;
 const url=new URL(req.url);
 const fixtureId=url.searchParams.get('fixtureId');
 const wallet=url.searchParams.get('wallet');
 let ctx;
 try{
  ctx=fixtureContext({env,origin:pre.origin,fixtureId,wallet});
 }catch{
  return jsonResponse({error:'Invalid fixture identity'},400);
 }
 try{
  const sql=connectSql(env.TG_SYNTHETIC_DATABASE_URL);
  const state=await readFixtureState(sql,ctx,{storeFactory});
  return jsonResponse({ok:true,state},200);
 }catch{
  return jsonResponse({error:'Fixture readback unavailable'},502);
 }
}

export async function handleFixturePost(req,{env=process.env,connectSql=connectDatabase,storeFactory=databaseStore,scanFn,now=()=>new Date().toISOString(),explain,verifyIsolation=true}={}){
 const pre=preflightRequest(req,env);
 if(pre.error)return pre.error;
 let body;
 try{body=await req.json();}catch{return jsonResponse({error:'Invalid JSON body'},400);}
 if(!body||typeof body!=='object'||Array.isArray(body))return jsonResponse({error:'Invalid request body'},400);
 const action=body.action;

 if(action==='enable'){
  // Server MUST generate fixtureId and synthetic wallet; reject arbitrary wallets or existing orgs.
  if(body.wallet!==undefined||body.fixtureId!==undefined||body.organizationId!==undefined){
   return jsonResponse({error:'Fixture identity is server-generated and cannot be supplied by caller'},400);
  }
  const payrollUsd=body.payrollUsd===undefined?10000:body.payrollUsd;
  if(!validPolicyBody({payrollUsd})||payrollUsd<=0){
   return jsonResponse({error:'Invalid payrollUsd policy value'},400);
  }
  const policy={payrollUsd,maxConcentration:0.6,minPayrollCoverage:1};
  const identity=generateFixtureIdentity();
  const ctx=fixtureContext({env,origin:pre.origin,fixtureId:identity.fixtureId,wallet:identity.wallet});
  try{
   const sql=connectSql(env.TG_SYNTHETIC_DATABASE_URL);
   const isolation=verifyIsolation
    ?await verifyFixtureDatabaseIsolation(sql,ctx,{expectedDatabase:env.TG_SYNTHETIC_EXPECTED_DB,expectedRole:env.TG_SYNTHETIC_EXPECTED_ROLE})
    :null;
   await enableFixture(sql,ctx,policy);
   return jsonResponse({
    ok:true,
    action:'enable',
    fixtureId:ctx.organizationId,
    wallet:ctx.wallet,
    walletRedacted:redactWallet(ctx.wallet),
    organizationName:ctx.organizationName,
    policy,
    enabled:true,
    isolation
   },200);
  }catch(err){
   return jsonResponse({
    ok:false,
    action:'enable',
    error:'Fixture enable failed',
    reason:redactSecrets(err?.message||'Database unavailable',env)
   },502);
  }
 }

 if(!['tick','re_due','cleanup'].includes(action)){
  return jsonResponse({error:'Unsupported fixture action'},400);
 }

 let ctx;
 try{
  ctx=fixtureContext({env,origin:pre.origin,fixtureId:body.fixtureId,wallet:body.wallet});
 }catch{
  return jsonResponse({error:'Invalid fixture identity'},400);
 }

 if(action==='tick'){
  try{
   const sql=connectSql(env.TG_SYNTHETIC_DATABASE_URL);
   const tick=await runFixtureTick(sql,ctx,{scanFn,now,explain,storeFactory});
   const state=await readFixtureState(sql,ctx,{storeFactory});
   return jsonResponse({ok:true,action:'tick',tick,state},200);
  }catch(err){
   return jsonResponse({
    ok:false,
    action:'tick',
    error:'Fixture tick failed',
    reason:redactSecrets(err?.message||'Tick unavailable',env)
   },502);
  }
 }

 if(action==='re_due'){
  try{
   const sql=connectSql(env.TG_SYNTHETIC_DATABASE_URL);
   const rows=await reDueFixture(sql,ctx);
   if(!rows.length)return jsonResponse({error:'Fixture wallet not found'},404);
   return jsonResponse({ok:true,action:'re_due',fixtureId:ctx.organizationId,wallet:ctx.wallet,reDue:true},200);
  }catch(err){
   return jsonResponse({
    ok:false,
    action:'re_due',
    error:'Fixture re-due failed',
    reason:redactSecrets(err?.message||'Re-due unavailable',env)
   },502);
  }
 }

 // action === 'cleanup': never swallow failures; return redacted failure evidence on error or residual row.
 let deleted=null;
 let stateAfter=null;
 try{
  const sql=connectSql(env.TG_SYNTHETIC_DATABASE_URL);
  deleted=await cleanupFixture(sql,ctx);
  stateAfter=await readFixtureState(sql,ctx,{storeFactory});
  if(stateAfter.present!==false){
   return jsonResponse({
    ok:false,
    action:'cleanup',
    cleanupFailed:true,
    error:'Fixture cleanup verification failed: wallet still present',
    evidence:{
     fixtureId:ctx.organizationId,
     walletRedacted:redactWallet(ctx.wallet),
     deletedCount:Array.isArray(deleted)?deleted.length:0,
     presentAfterAttempt:true,
     observationsRemaining:stateAfter.observationsCount,
     at:now()
    }
   },500);
  }
  return jsonResponse({
   ok:true,
   action:'cleanup',
   deletedCount:Array.isArray(deleted)?deleted.length:0,
   deletedWallet:deleted?.[0]?.address??null,
   presentAfterCleanup:false,
   stateAfter
  },200);
 }catch(err){
  return jsonResponse({
   ok:false,
   action:'cleanup',
   cleanupFailed:true,
   error:'Fixture cleanup failed',
   evidence:{
    fixtureId:ctx.organizationId,
    walletRedacted:redactWallet(ctx.wallet),
    reason:redactSecrets(err?.message||'Cleanup error',env),
    presentAfterAttempt:stateAfter?.present??'unknown',
    at:now()
   }
  },500);
 }
}
