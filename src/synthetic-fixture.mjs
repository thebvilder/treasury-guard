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

function normalizeHostLabel(host){
 const lower=String(host||'').trim().toLowerCase();
 const labels=lower.split('.');
 if(labels[0])labels[0]=labels[0].replace(/-pooler$/i,'');
 return {rawHost:lower,normalizedHost:labels.join('.'),endpointId:labels[0]||''};
}

export function normalizeDatabaseTarget(connectionString){
 if(typeof connectionString!=='string'||!connectionString.trim()){
  throw Error('Database connection URL is required');
 }
 let u;
 try{
  u=new URL(connectionString);
 }catch{
  throw Error('Invalid database connection URL');
 }
 if(!['postgresql:','postgres:'].includes(u.protocol)||!u.hostname){
  throw Error('Invalid PostgreSQL database URL');
 }
 const database=decodeURIComponent(u.pathname.replace(/^\/+/,'')).trim();
 if(!database){
  throw Error('Database name is required in connection URL');
 }
 const {rawHost,normalizedHost,endpointId}=normalizeHostLabel(u.hostname);
 const options=u.searchParams.get('options')||'';
 const epMatch=options.match(/(?:^|[,\s])endpoint=([^\s,&]+)/i);
 const optionsEndpoint=epMatch?epMatch[1].trim().toLowerCase().replace(/-pooler$/i,''):null;
 const port=u.port||'5432';
 return {rawHost,normalizedHost,endpointId,optionsEndpoint,port,database};
}

export function assertDistinctFixtureDatabaseUrls(env){
 if(!env?.TG_SYNTHETIC_DATABASE_URL||!env?.DATABASE_URL){
  throw Error('Separate fixture database required');
 }
 const expectedDatabase=typeof env.TG_SYNTHETIC_EXPECTED_DB==='string'?env.TG_SYNTHETIC_EXPECTED_DB.trim():'';
 const expectedRole=typeof env.TG_SYNTHETIC_EXPECTED_ROLE==='string'?env.TG_SYNTHETIC_EXPECTED_ROLE.trim():'';
 if(!expectedDatabase)throw Error('TG_SYNTHETIC_EXPECTED_DB is required for fixture isolation');
 if(!expectedRole)throw Error('TG_SYNTHETIC_EXPECTED_ROLE is required for fixture isolation');

 const shared=normalizeDatabaseTarget(env.DATABASE_URL);
 const fixture=normalizeDatabaseTarget(env.TG_SYNTHETIC_DATABASE_URL);

 const sameEndpoint=
  env.TG_SYNTHETIC_DATABASE_URL===env.DATABASE_URL||
  (fixture.normalizedHost===shared.normalizedHost&&fixture.port===shared.port)||
  (fixture.optionsEndpoint&&shared.optionsEndpoint&&fixture.optionsEndpoint===shared.optionsEndpoint)||
  (fixture.optionsEndpoint&&fixture.optionsEndpoint===shared.endpointId)||
  (shared.optionsEndpoint&&shared.optionsEndpoint===fixture.endpointId);

 if(sameEndpoint){
  throw Error('Fixture database must use a distinct endpoint/branch from shared DATABASE_URL');
 }

 if(fixture.database!==expectedDatabase){
  throw Error('Fixture database mismatch');
 }

 const expectedEndpoint=typeof env.TG_SYNTHETIC_EXPECTED_ENDPOINT==='string'&&env.TG_SYNTHETIC_EXPECTED_ENDPOINT.trim()
  ?env.TG_SYNTHETIC_EXPECTED_ENDPOINT.trim()
  :null;
 if(expectedEndpoint){
  const exp=normalizeHostLabel(expectedEndpoint);
  const matchesFixture=
   exp.normalizedHost===fixture.normalizedHost||
   exp.endpointId===fixture.endpointId&&!expectedEndpoint.includes('.')||
   exp.rawHost===fixture.rawHost;
  if(!matchesFixture){
   throw Error('Fixture database endpoint mismatch');
  }
  if(exp.normalizedHost===shared.normalizedHost||(exp.endpointId===shared.endpointId&&!expectedEndpoint.includes('.'))){
   throw Error('Fixture database must use a distinct endpoint/branch from shared DATABASE_URL');
  }
 }

 const expectedBranchId=typeof env.TG_SYNTHETIC_EXPECTED_BRANCH_ID==='string'&&env.TG_SYNTHETIC_EXPECTED_BRANCH_ID.trim()
  ?env.TG_SYNTHETIC_EXPECTED_BRANCH_ID.trim()
  :null;
 const sharedBranchId=typeof env.TG_SHARED_BRANCH_ID==='string'&&env.TG_SHARED_BRANCH_ID.trim()
  ?env.TG_SHARED_BRANCH_ID.trim()
  :null;
 if(expectedBranchId&&sharedBranchId&&expectedBranchId===sharedBranchId){
  throw Error('Fixture database must use a distinct endpoint/branch from shared DATABASE_URL');
 }

 return {
  fixture,
  shared,
  expectedDatabase,
  expectedRole,
  expectedEndpoint,
  expectedBranchId,
  sharedBranchId
 };
}

export function fixtureContext({env,origin,fixtureId,wallet,isAddress}){
 if(env?.VERCEL_ENV!=='preview'||env?.TG_SYNTHETIC_FIXTURE_ENABLED!=='1')throw Error('Isolated preview required');
 if(!isExactHttpsOrigin(origin)||origin!==env.TG_SYNTHETIC_ORIGIN)throw Error('Exact preview origin required');
 const dbMeta=assertDistinctFixtureDatabaseUrls(env);
 const validator=typeof isAddress==='function'?isAddress:(w=>isSyntheticFixtureWallet(fixtureId,w));
 if(typeof fixtureId!=='string'||fixtureId.toLowerCase()===DEV_ORG_ID||!UUID_V4.test(fixtureId)||!validator(wallet)){
  throw Error('Invalid fixture identity');
 }
 return {
  fixtureId,
  organizationId:fixtureId,
  organizationName:FIXTURE_PREFIX+fixtureId,
  wallet,
  expectedDatabase:dbMeta.expectedDatabase,
  expectedRole:dbMeta.expectedRole,
  expectedEndpoint:dbMeta.expectedEndpoint,
  expectedBranchId:dbMeta.expectedBranchId,
  sharedBranchId:dbMeta.sharedBranchId,
  endpointHost:dbMeta.fixture.normalizedHost,
  endpointId:dbMeta.fixture.endpointId
 };
}

export async function verifyFixtureDatabaseIsolation(sql,ctx,{env,expectedDatabase,expectedRole,expectedEndpoint,expectedBranchId,sharedBranchId,expectedIdentity}={}){
 if(!ctx?.organizationId||ctx.organizationId.toLowerCase()===DEV_ORG_ID)throw Error('Invalid fixture identity');
 let urlMeta=null;
 if(env){
  urlMeta=assertDistinctFixtureDatabaseUrls(env);
 }
 const reqDb=String(expectedDatabase??urlMeta?.expectedDatabase??ctx?.expectedDatabase??'').trim();
 const reqRole=String(expectedRole??urlMeta?.expectedRole??ctx?.expectedRole??'').trim();
 if(!reqDb)throw Error('Expected fixture database name (TG_SYNTHETIC_EXPECTED_DB) is required');
 if(!reqRole)throw Error('Expected fixture role (TG_SYNTHETIC_EXPECTED_ROLE) is required');

 const reqEndpoint=String(expectedEndpoint??urlMeta?.expectedEndpoint??ctx?.expectedEndpoint??'').trim()||null;
 const actualEndpoint=urlMeta?.fixture?.normalizedHost??ctx?.endpointHost??null;
 const actualEndpointId=urlMeta?.fixture?.endpointId??ctx?.endpointId??null;
 if(reqEndpoint&&actualEndpoint){
  const exp=normalizeHostLabel(reqEndpoint);
  const ok=exp.normalizedHost===actualEndpoint||(exp.endpointId===actualEndpointId&&!reqEndpoint.includes('.'));
  if(!ok)throw Error('Fixture database endpoint mismatch');
 }

 const reqBranchId=String(expectedBranchId??urlMeta?.expectedBranchId??ctx?.expectedBranchId??'').trim()||null;
 const blockedSharedBranchId=String(sharedBranchId??urlMeta?.sharedBranchId??ctx?.sharedBranchId??'').trim()||null;
 if(reqBranchId&&blockedSharedBranchId&&reqBranchId===blockedSharedBranchId){
  throw Error('Fixture database branch matches shared TG_SHARED_BRANCH_ID');
 }

 const rows=await sql.query(
  `SELECT current_database() AS database_name,
          current_user AS role_name,
          current_setting('search_path', true) AS search_path,
          current_setting('neon.branch_id', true) AS neon_branch_id,
          rolsuper AS is_superuser,
          rolbypassrls AS bypass_rls,
          rolcreaterole AS can_create_role,
          rolcreatedb AS can_create_db,
          rolreplication AS is_replication
   FROM pg_roles
   WHERE rolname = current_user`,
  []
 );
 const row=rows?.[0];
 if(!row||typeof row.database_name!=='string'||typeof row.role_name!=='string'){
  throw Error('Unable to attest fixture database isolation');
 }
 if(row.is_superuser===true)throw Error('Fixture database role must be non-superuser');
 if(row.bypass_rls===true)throw Error('Fixture database role must not bypass RLS');
 if(row.can_create_role===true)throw Error('Fixture database role must not have CREATEROLE privilege');
 if(row.can_create_db===true)throw Error('Fixture database role must not have CREATEDB privilege');
 if(row.is_replication===true)throw Error('Fixture database role must not have REPLICATION privilege');
 if(
  row.is_superuser!==false||
  row.bypass_rls!==false||
  row.can_create_role!==false||
  row.can_create_db!==false||
  row.is_replication!==false
 ){
  throw Error('Unable to verify least-privilege fixture role flags');
 }

 if(row.database_name!==reqDb)throw Error('Fixture database mismatch');
 if(row.role_name!==reqRole)throw Error('Fixture role mismatch');

 const neonBranchId=typeof row.neon_branch_id==='string'&&row.neon_branch_id.trim()?row.neon_branch_id.trim():null;
 if(reqBranchId&&neonBranchId!==reqBranchId){
  throw Error('Fixture Neon branch ID mismatch');
 }
 if(blockedSharedBranchId&&neonBranchId&&neonBranchId===blockedSharedBranchId){
  throw Error('Fixture database branch matches shared TG_SHARED_BRANCH_ID');
 }

 if(expectedIdentity&&typeof expectedIdentity==='object'){
  if(expectedIdentity.database!==undefined&&row.database_name!==expectedIdentity.database){
   throw Error('Fixture isolation config drift detected (database)');
  }
  if(expectedIdentity.role!==undefined&&row.role_name!==expectedIdentity.role){
   throw Error('Fixture isolation config drift detected (role)');
  }
  if(expectedIdentity.endpoint!==undefined&&actualEndpoint!==expectedIdentity.endpoint){
   throw Error('Fixture isolation config drift detected (endpoint)');
  }
  if(expectedIdentity.neonBranchId!==undefined&&neonBranchId!==expectedIdentity.neonBranchId){
   throw Error('Fixture isolation config drift detected (neonBranchId)');
  }
 }

 const devCheck=await sql.query(
  'SELECT count(*)::int AS count FROM organizations WHERE id=$1 AND name LIKE $2',
  [DEV_ORG_ID,FIXTURE_PREFIX+'%']
 );
 if(Number(devCheck?.[0]?.count??0)>0)throw Error('Development organization name matches fixture prefix');

 return {
  database:row.database_name,
  role:row.role_name,
  searchPath:row.search_path??null,
  endpoint:actualEndpoint,
  neonBranchId,
  isSuperuser:false,
  bypassRls:false,
  canCreateRole:false,
  canCreateDb:false,
  isReplication:false,
  leastPrivilegeVerified:true,
  devOrgId:DEV_ORG_ID
 };
}

export async function snapshotDevOrg(sql){
 const rows=await sql.query(
  `SELECT
    (SELECT count(*)::int FROM organizations WHERE id=$1) AS organizations_count,
    (SELECT COALESCE(md5(string_agg(id::text || ':' || name, '|' ORDER BY id)), 'empty') FROM organizations WHERE id=$1) AS organizations_digest,
    (SELECT count(*)::int FROM monitored_wallets WHERE organization_id=$1) AS wallets_count,
    (SELECT COALESCE(md5(string_agg(id::text || ':' || address || ':' || enabled::text || ':' || COALESCE(next_scan_at::text, '') || ':' || policy::text, '|' ORDER BY id)), 'empty') FROM monitored_wallets WHERE organization_id=$1) AS wallets_digest,
    (SELECT count(*)::int FROM scans s JOIN monitored_wallets w ON w.id=s.wallet_id WHERE w.organization_id=$1) AS observations_count,
    (SELECT max(s.observed_at)::text FROM scans s JOIN monitored_wallets w ON w.id=s.wallet_id WHERE w.organization_id=$1) AS latest_observation_at,
    (SELECT count(*)::int FROM alert_events e JOIN scans s ON s.id=e.scan_id JOIN monitored_wallets w ON w.id=s.wallet_id WHERE w.organization_id=$1) AS alert_events_count,
    (SELECT max(e.observed_at)::text FROM alert_events e JOIN scans s ON s.id=e.scan_id JOIN monitored_wallets w ON w.id=s.wallet_id WHERE w.organization_id=$1) AS latest_alert_event_at`,
  [DEV_ORG_ID]
 );
 const row=rows?.[0];
 if(!row||row.organizations_count===undefined||row.wallets_count===undefined){
  throw Error('Unable to snapshot shared development organization');
 }
 return {
  devOrgId:DEV_ORG_ID,
  organizationsCount:Number(row.organizations_count),
  organizationsDigest:String(row.organizations_digest??'empty'),
  walletsCount:Number(row.wallets_count),
  walletsDigest:String(row.wallets_digest??'empty'),
  observationsCount:Number(row.observations_count??0),
  latestObservationAt:row.latest_observation_at??null,
  alertEventsCount:Number(row.alert_events_count??0),
  latestAlertEventAt:row.latest_alert_event_at??null
 };
}

export function assertDevOrgUnchanged(before,after){
 const keys=[
  'devOrgId',
  'organizationsCount',
  'organizationsDigest',
  'walletsCount',
  'walletsDigest',
  'observationsCount',
  'latestObservationAt',
  'alertEventsCount',
  'latestAlertEventAt'
 ];
 const changedFields=keys.filter(k=>before?.[k]!==after?.[k]);
 if(!before||!after||changedFields.length>0){
  const err=Error('Shared development organization state changed during fixture operation');
  err.code='DEV_ORG_MUTATED';
  err.devOrgProof={
   devOrgId:DEV_ORG_ID,
   devOrgUnchanged:false,
   changedFields,
   before:before??null,
   after:after??null
  };
  throw err;
 }
 return {
  devOrgId:DEV_ORG_ID,
  devOrgUnchanged:true,
  before,
  after
 };
}

export async function enableFixture(sql,ctx,policy){
 const {organizationId:id,organizationName:name,wallet}=ctx;
 if(!id||id.toLowerCase()===DEV_ORG_ID)throw Error('Invalid fixture identity');
 await sql.transaction([
  sql.query('INSERT INTO organizations(id,name) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',[id,name]),
  sql.query('INSERT INTO monitored_wallets(organization_id,address,policy,enabled,next_scan_at) SELECT id,$3,$4::jsonb,true,now() FROM organizations WHERE id=$1 AND name=$2 ON CONFLICT(organization_id,address) DO UPDATE SET policy=EXCLUDED.policy,enabled=true,next_scan_at=now()',[id,name,wallet,JSON.stringify(policy)])
 ]);
}

export async function reDueFixture(sql,ctx){
 if(!ctx?.organizationId||ctx.organizationId.toLowerCase()===DEV_ORG_ID)throw Error('Invalid fixture identity');
 return sql.query(
  'UPDATE monitored_wallets w SET enabled=true,next_scan_at=now() FROM organizations o WHERE w.organization_id=o.id AND o.id=$1 AND o.name=$2 AND w.address=$3 RETURNING w.address,w.next_scan_at',
  [ctx.organizationId,ctx.organizationName,ctx.wallet]
 );
}

export async function claimFixture(sql,ctx){
 if(!ctx?.organizationId||ctx.organizationId.toLowerCase()===DEV_ORG_ID)throw Error('Invalid fixture identity');
 return sql.query(`WITH due AS (
 SELECT w.id FROM monitored_wallets w JOIN organizations o ON o.id=w.organization_id
 WHERE o.id=$1 AND o.name=$2 AND w.address=$3 AND w.enabled AND w.next_scan_at<=now()
 FOR UPDATE OF w SKIP LOCKED
 ) UPDATE monitored_wallets w SET next_scan_at=now()+make_interval(secs=>GREATEST(w.interval_seconds,300)) FROM due WHERE w.id=due.id RETURNING w.address,w.policy`,[ctx.organizationId,ctx.organizationName,ctx.wallet]);
}

export async function cleanupFixture(sql,ctx){
 if(!ctx?.organizationId||ctx.organizationId.toLowerCase()===DEV_ORG_ID||ctx.organizationName!==FIXTURE_PREFIX+ctx.organizationId){
  throw Error('Invalid fixture identity');
 }
 const results=await sql.transaction([
  sql.query(
   'SELECT id FROM organizations WHERE id=$1 AND name=$2 AND id<>$3 FOR UPDATE',
   [ctx.organizationId,ctx.organizationName,DEV_ORG_ID]
  ),
  sql.query(
   'DELETE FROM alert_events e USING scans s, monitored_wallets w, organizations o WHERE e.scan_id=s.id AND s.wallet_id=w.id AND w.organization_id=o.id AND o.id=$1 AND o.name=$2 AND w.address=$3 AND o.id<>$4 RETURNING e.id',
   [ctx.organizationId,ctx.organizationName,ctx.wallet,DEV_ORG_ID]
  ),
  sql.query(
   'DELETE FROM scans s USING monitored_wallets w, organizations o WHERE s.wallet_id=w.id AND w.organization_id=o.id AND o.id=$1 AND o.name=$2 AND w.address=$3 AND o.id<>$4 RETURNING s.id',
   [ctx.organizationId,ctx.organizationName,ctx.wallet,DEV_ORG_ID]
  ),
  sql.query(
   'DELETE FROM monitored_wallets w USING organizations o WHERE w.organization_id=o.id AND o.id=$1 AND o.name=$2 AND w.address=$3 AND o.id<>$4 RETURNING w.address',
   [ctx.organizationId,ctx.organizationName,ctx.wallet,DEV_ORG_ID]
  ),
  sql.query(
   'DELETE FROM organizations WHERE id=$1 AND name=$2 AND id<>$3 AND NOT EXISTS (SELECT 1 FROM monitored_wallets w WHERE w.organization_id=organizations.id) RETURNING id',
   [ctx.organizationId,ctx.organizationName,DEV_ORG_ID]
  )
 ]);
 const deletedEvents=results?.[1]??[];
 const deletedObservations=results?.[2]??[];
 const deletedWallets=results?.[3]??[];
 const deletedOrganizations=results?.[4]??[];
 return {
  deletedEventsCount:deletedEvents.length,
  deletedObservationsCount:deletedObservations.length,
  deletedWalletsCount:deletedWallets.length,
  deletedWallet:deletedWallets?.[0]?.address??null,
  deletedOrganizationsCount:deletedOrganizations.length,
  deletedOrganizationId:deletedOrganizations?.[0]?.id??null
 };
}

export async function readFixtureState(sql,ctx,{storeFactory=databaseStore}={}){
 const orgRows=await sql.query(
  'SELECT id,name FROM organizations WHERE id=$1 AND name=$2 LIMIT 1',
  [ctx.organizationId,ctx.organizationName]
 );
 const organizationPresent=orgRows.length>0;
 const wallets=await sql.query(
  'SELECT w.address,w.policy,w.enabled,w.next_scan_at FROM monitored_wallets w JOIN organizations o ON o.id=w.organization_id WHERE o.id=$1 AND o.name=$2 AND w.address=$3 LIMIT 1',
  [ctx.organizationId,ctx.organizationName,ctx.wallet]
 );
 const walletPresent=wallets.length>0;
 const obsCountRows=await sql.query(
  'SELECT count(*)::int AS count FROM scans s JOIN monitored_wallets w ON w.id=s.wallet_id WHERE w.organization_id=$1',
  [ctx.organizationId]
 );
 const eventCountRows=await sql.query(
  'SELECT count(*)::int AS count FROM alert_events e JOIN scans s ON s.id=e.scan_id JOIN monitored_wallets w ON w.id=s.wallet_id WHERE w.organization_id=$1',
  [ctx.organizationId]
 );
 const store=storeFactory(sql,{organizationId:ctx.organizationId,organizationName:ctx.organizationName,createIfMissing:false});
 const last=walletPresent?await store.load(ctx.wallet):null;
 const observationsCount=Number(obsCountRows?.[0]?.count??(last?1:0));
 const eventsCount=Number(eventCountRows?.[0]?.count??(last?.history?.length??0));
 const alerts=last?.alerts??[];
 const alertsCount=alerts.length;
 const fullyAbsent=!organizationPresent&&!walletPresent&&observationsCount===0&&alertsCount===0&&eventsCount===0;
 return {
  present:walletPresent,
  organizationPresent,
  walletPresent,
  fullyAbsent,
  wallet:walletPresent?wallets[0].address:ctx.wallet,
  organizationId:ctx.organizationId,
  enabled:walletPresent?Boolean(wallets[0].enabled):false,
  nextScanAt:walletPresent?(wallets[0].next_scan_at??null):null,
  policy:walletPresent?wallets[0].policy:null,
  observationsCount,
  alertsCount,
  eventsCount,
  latestObservedAt:last?.at??null,
  alerts,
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
 const store=storeFactory(sql,{organizationId:ctx.organizationId,organizationName:ctx.organizationName,createIfMissing:false});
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
 const saveResult=await store.save(row.address,scan,row.policy);
 if(saveResult&&saveResult.persisted===false){
  return {
   processed:0,
   events:0,
   abortedBecauseCleanedUp:true,
   wallet:row.address,
   organizationId:ctx.organizationId
  };
 }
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
 try{
  assertDistinctFixtureDatabaseUrls(env);
 }catch(err){
  return {error:jsonResponse({error:'Isolated fixture database not configured',reason:redactSecrets(err?.message||'Invalid database isolation config',env)},503)};
 }
 if(!fixtureAuthOk(req,env)){
  return {error:jsonResponse({error:'Unauthorized'},401)};
 }
 return {origin:reqOrigin};
}

function parseExpectedIdentity(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return undefined;
 const out={};
 if(typeof raw.database==='string')out.database=raw.database;
 if(typeof raw.role==='string')out.role=raw.role;
 if(typeof raw.endpoint==='string')out.endpoint=raw.endpoint;
 if(raw.neonBranchId===null||typeof raw.neonBranchId==='string')out.neonBranchId=raw.neonBranchId;
 return Object.keys(out).length?out:undefined;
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

export async function handleFixturePost(req,{env=process.env,connectSql=connectDatabase,storeFactory=databaseStore,scanFn,now=()=>new Date().toISOString(),explain,verifyIsolation=true,expectedIdentity:injectedExpectedIdentity}={}){
 const pre=preflightRequest(req,env);
 if(pre.error)return pre.error;
 let body;
 try{body=await req.json();}catch{return jsonResponse({error:'Invalid JSON body'},400);}
 if(!body||typeof body!=='object'||Array.isArray(body))return jsonResponse({error:'Invalid request body'},400);
 const action=body.action;
 const expectedIdentity=injectedExpectedIdentity??parseExpectedIdentity(body.expectedIdentity);

 const runAttestation=async(sql,ctx)=>verifyIsolation
  ?await verifyFixtureDatabaseIsolation(sql,ctx,{
    env,
    expectedDatabase:env.TG_SYNTHETIC_EXPECTED_DB,
    expectedRole:env.TG_SYNTHETIC_EXPECTED_ROLE,
    expectedEndpoint:env.TG_SYNTHETIC_EXPECTED_ENDPOINT,
    expectedBranchId:env.TG_SYNTHETIC_EXPECTED_BRANCH_ID,
    sharedBranchId:env.TG_SHARED_BRANCH_ID,
    expectedIdentity
   })
  :null;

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
   const isolation=await runAttestation(sql,ctx);
   const devOrgBefore=await snapshotDevOrg(sql);
   await enableFixture(sql,ctx,policy);
   const devOrgAfter=await snapshotDevOrg(sql);
   const devOrgProof=assertDevOrgUnchanged(devOrgBefore,devOrgAfter);
   return jsonResponse({
    ok:true,
    action:'enable',
    fixtureId:ctx.organizationId,
    wallet:ctx.wallet,
    walletRedacted:redactWallet(ctx.wallet),
    organizationName:ctx.organizationName,
    policy,
    enabled:true,
    isolation:isolation?{...isolation,devOrgUnchanged:true,devOrgUntouched:true}:null,
    devOrgProof
   },200);
  }catch(err){
   const status=err?.code==='DEV_ORG_MUTATED'?500:502;
   return jsonResponse({
    ok:false,
    action:'enable',
    error:'Fixture enable failed',
    reason:redactSecrets(err?.message||'Database unavailable',env),
    ...(err?.devOrgProof?{devOrgProof:err.devOrgProof}:{})
   },status);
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
   const isolation=await runAttestation(sql,ctx);
   const devOrgBefore=await snapshotDevOrg(sql);
   const tick=await runFixtureTick(sql,ctx,{scanFn,now,explain,storeFactory});
   const state=await readFixtureState(sql,ctx,{storeFactory});
   const devOrgAfter=await snapshotDevOrg(sql);
   const devOrgProof=assertDevOrgUnchanged(devOrgBefore,devOrgAfter);
   return jsonResponse({
    ok:true,
    action:'tick',
    tick,
    state,
    isolation:isolation?{...isolation,devOrgUnchanged:true,devOrgUntouched:true}:null,
    devOrgProof
   },200);
  }catch(err){
   const status=err?.code==='DEV_ORG_MUTATED'?500:502;
   return jsonResponse({
    ok:false,
    action:'tick',
    error:'Fixture tick failed',
    reason:redactSecrets(err?.message||'Tick unavailable',env),
    ...(err?.devOrgProof?{devOrgProof:err.devOrgProof}:{})
   },status);
  }
 }

 if(action==='re_due'){
  try{
   const sql=connectSql(env.TG_SYNTHETIC_DATABASE_URL);
   const isolation=await runAttestation(sql,ctx);
   const devOrgBefore=await snapshotDevOrg(sql);
   const rows=await reDueFixture(sql,ctx);
   const devOrgAfter=await snapshotDevOrg(sql);
   const devOrgProof=assertDevOrgUnchanged(devOrgBefore,devOrgAfter);
   if(!rows.length){
    return jsonResponse({
     error:'Fixture wallet not found',
     isolation:isolation?{...isolation,devOrgUnchanged:true,devOrgUntouched:true}:null,
     devOrgProof
    },404);
   }
   return jsonResponse({
    ok:true,
    action:'re_due',
    fixtureId:ctx.organizationId,
    wallet:ctx.wallet,
    reDue:true,
    isolation:isolation?{...isolation,devOrgUnchanged:true,devOrgUntouched:true}:null,
    devOrgProof
   },200);
  }catch(err){
   const status=err?.code==='DEV_ORG_MUTATED'?500:502;
   return jsonResponse({
    ok:false,
    action:'re_due',
    error:'Fixture re-due failed',
    reason:redactSecrets(err?.message||'Re-due unavailable',env),
    ...(err?.devOrgProof?{devOrgProof:err.devOrgProof}:{})
   },status);
  }
 }

 // action === 'cleanup': attest first, never swallow failures; return redacted failure evidence on error or residual row.
 let deleted=null;
 let stateAfter=null;
 let isolation=null;
 let devOrgProof=null;
 try{
  const sql=connectSql(env.TG_SYNTHETIC_DATABASE_URL);
  isolation=await runAttestation(sql,ctx);
  const devOrgBefore=await snapshotDevOrg(sql);
  deleted=await cleanupFixture(sql,ctx);
  stateAfter=await readFixtureState(sql,ctx,{storeFactory});
  const devOrgAfter=await snapshotDevOrg(sql);
  devOrgProof=assertDevOrgUnchanged(devOrgBefore,devOrgAfter);
  if(stateAfter.fullyAbsent!==true){
   return jsonResponse({
    ok:false,
    action:'cleanup',
    cleanupFailed:true,
    error:'Fixture cleanup verification failed: residual fixture rows remain',
    isolation:isolation?{...isolation,devOrgUnchanged:true,devOrgUntouched:true}:null,
    devOrgProof,
    evidence:{
     fixtureId:ctx.organizationId,
     walletRedacted:redactWallet(ctx.wallet),
     deletedCount:deleted?.deletedWalletsCount??0,
     deletedWalletsCount:deleted?.deletedWalletsCount??0,
     deletedOrganizationsCount:deleted?.deletedOrganizationsCount??0,
     deletedObservationsCount:deleted?.deletedObservationsCount??0,
     deletedEventsCount:deleted?.deletedEventsCount??0,
     presentAfterAttempt:stateAfter.walletPresent,
     walletPresentAfterAttempt:stateAfter.walletPresent,
     organizationPresentAfterAttempt:stateAfter.organizationPresent,
     observationsRemaining:stateAfter.observationsCount,
     alertsRemaining:stateAfter.alertsCount,
     eventsRemaining:stateAfter.eventsCount,
     fullyAbsent:false,
     at:now()
    }
   },500);
  }
  return jsonResponse({
   ok:true,
   action:'cleanup',
   deletedCount:deleted?.deletedWalletsCount??0,
   deletedWalletsCount:deleted?.deletedWalletsCount??0,
   deletedOrganizationsCount:deleted?.deletedOrganizationsCount??0,
   deletedObservationsCount:deleted?.deletedObservationsCount??0,
   deletedEventsCount:deleted?.deletedEventsCount??0,
   deletedWallet:deleted?.deletedWallet??null,
   presentAfterCleanup:false,
   organizationPresentAfterCleanup:false,
   fullyAbsent:true,
   stateAfter,
   isolation:isolation?{...isolation,devOrgUnchanged:true,devOrgUntouched:true}:null,
   devOrgProof
  },200);
 }catch(err){
  return jsonResponse({
   ok:false,
   action:'cleanup',
   cleanupFailed:true,
   error:'Fixture cleanup failed',
   ...(err?.devOrgProof?{devOrgProof:err.devOrgProof}:{}),
   evidence:{
    fixtureId:ctx.organizationId,
    walletRedacted:redactWallet(ctx.wallet),
    reason:redactSecrets(err?.message||'Cleanup error',env),
    presentAfterAttempt:stateAfter?.walletPresent??'unknown',
    organizationPresentAfterAttempt:stateAfter?.organizationPresent??'unknown',
    observationsRemaining:stateAfter?.observationsCount??'unknown',
    eventsRemaining:stateAfter?.eventsCount??'unknown',
    fullyAbsent:stateAfter?.fullyAbsent??false,
    at:now()
   }
  },500);
 }
}
