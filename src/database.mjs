import {neon} from '@neondatabase/serverless';
import {readFile} from 'node:fs/promises';
import {isAddress} from './solana.mjs';
export const DEV_ORG='913efac1-22f1-4b39-aee8-ac6515d35f15';
export const DEV_ORG_NAME='Treasury Guard development';
export function connectDatabase(connectionString=process.env.DATABASE_URL){
 if(!connectionString)throw Error('Database is not configured');
 const u=new URL(connectionString);
 if(!['postgresql:','postgres:'].includes(u.protocol)||!u.hostname.endsWith('.neon.tech')||!['require','verify-full'].includes(u.searchParams.get('sslmode')))throw Error('Expected TLS Neon connection');
 return neon(connectionString);
}
export async function migrate(sql){
 const source=await readFile(new URL('../db/schema.sql',import.meta.url),'utf8');
 // This migration consists of static DDL, with no semicolons in literals.
 const statements=source.replace(/^\s*--.*$/gm,'').split(';').map(s=>s.trim()).filter(s=>s&&!['BEGIN','COMMIT'].includes(s));
 await sql.transaction(statements.map(s=>sql.query(s)));
}
export function databaseStore(sql,{organizationId=DEV_ORG,organizationName=DEV_ORG_NAME,createIfMissing=true}={}){
 if(typeof organizationId!=='string'||!organizationId.trim()||typeof organizationName!=='string'||!organizationName.trim())throw Error('Invalid organization scope');
 const valid=wallet=>{if(!isAddress(wallet))throw Error('Invalid public wallet');};
 return {
  async load(wallet){
   valid(wallet);
   const rows=await sql.query('SELECT s.observed_at AS at,s.report,s.liquidity,s.alerts,s.brief FROM scans s JOIN monitored_wallets w ON w.id=s.wallet_id WHERE w.organization_id=$1 AND w.address=$2 ORDER BY s.observed_at DESC LIMIT 1',[organizationId,wallet]);
   if(!rows.length)return null;
   const history=await sql.query('SELECT e.event_type AS type,e.alert_key AS key,e.observed_at AS at,e.alert FROM alert_events e JOIN scans s ON s.id=e.scan_id JOIN monitored_wallets w ON w.id=s.wallet_id WHERE w.organization_id=$1 AND w.address=$2 ORDER BY e.observed_at DESC LIMIT 1000',[organizationId,wallet]);
   return {...rows[0],wallet,history:history.reverse(),events:[]};
  },
  async save(wallet,state,policy){
   valid(wallet);if(!policy||!state.at)throw Error('Missing policy or observation time');
   if(!createIfMissing){
    const insertScanSql=`WITH w AS (
     SELECT mw.id FROM monitored_wallets mw
     JOIN organizations o ON o.id=mw.organization_id
     WHERE o.id=$1 AND o.name=$2 AND mw.address=$3
     FOR UPDATE OF mw
    ), s AS (
     INSERT INTO scans(wallet_id,observed_at,report,liquidity,alerts,brief)
     SELECT id,$4::timestamptz,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb FROM w
     ON CONFLICT(wallet_id,observed_at) DO UPDATE SET report=EXCLUDED.report,liquidity=EXCLUDED.liquidity,alerts=EXCLUDED.alerts,brief=EXCLUDED.brief
     RETURNING id
    )
    SELECT (SELECT count(*)::int FROM w) AS wallet_found, (SELECT id FROM s LIMIT 1) AS scan_id`;
    const insertEventsSql=`INSERT INTO alert_events(scan_id,alert_key,event_type,observed_at,alert)
     SELECT s.id,ev.key,ev.type,ev.at::timestamptz,ev.alert
     FROM scans s
     JOIN monitored_wallets mw ON mw.id=s.wallet_id
     JOIN organizations o ON o.id=mw.organization_id
     CROSS JOIN jsonb_to_recordset($5::jsonb) AS ev(key text,type text,at text,alert jsonb)
     WHERE o.id=$1 AND o.name=$2 AND mw.address=$3 AND s.observed_at=$4::timestamptz
     ON CONFLICT(scan_id,alert_key,event_type) DO NOTHING`;
    const results=await sql.transaction([
     sql.query('SELECT id FROM organizations WHERE id=$1 AND name=$2 FOR UPDATE',[organizationId,organizationName]),
     sql.query(insertScanSql,[organizationId,organizationName,wallet,state.at,JSON.stringify(state.report),JSON.stringify(state.liquidity),JSON.stringify(state.alerts),JSON.stringify(state.brief??null)]),
     sql.query(insertEventsSql,[organizationId,organizationName,wallet,state.at,JSON.stringify(state.events??[])])
    ]);
    const persisted=Number(results?.[1]?.[0]?.wallet_found??0)>0;
    return {persisted};
   }
   const sqlText=`WITH w AS (
    INSERT INTO monitored_wallets(organization_id,address,policy,enabled) VALUES ($1,$2,$3::jsonb,false)
    ON CONFLICT(organization_id,address) DO UPDATE SET policy=EXCLUDED.policy
    RETURNING id
   ), s AS (
    INSERT INTO scans(wallet_id,observed_at,report,liquidity,alerts,brief)
    SELECT id,$4::timestamptz,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb FROM w
    ON CONFLICT(wallet_id,observed_at) DO UPDATE SET report=EXCLUDED.report,liquidity=EXCLUDED.liquidity,alerts=EXCLUDED.alerts,brief=EXCLUDED.brief
    RETURNING id
   )
   INSERT INTO alert_events(scan_id,alert_key,event_type,observed_at,alert)
   SELECT s.id,e.key,e.type,e.at::timestamptz,e.alert FROM s CROSS JOIN jsonb_to_recordset($9::jsonb) AS e(key text,type text,at text,alert jsonb)
   ON CONFLICT(scan_id,alert_key,event_type) DO NOTHING`;
   await sql.transaction([
    sql.query('INSERT INTO organizations(id,name) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',[organizationId,organizationName]),
    sql.query(sqlText,[organizationId,wallet,JSON.stringify(policy),state.at,JSON.stringify(state.report),JSON.stringify(state.liquidity),JSON.stringify(state.alerts),JSON.stringify(state.brief??null),JSON.stringify(state.events??[])])
   ]);
   return {persisted:true};
  }
 };
}
