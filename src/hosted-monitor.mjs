import {digest,dispatch} from './dispatch.mjs';
import {connectDatabase,databaseStore} from './database.mjs';
import {monitorOnce} from './monitor.mjs';
import {explainScan} from './agent.mjs';
const ORG='913efac1-22f1-4b39-aee8-ac6515d35f15';
const NAME='Treasury Guard development';
export async function configureMonitor(wallet,policy,enabled=true){
 const sql=connectDatabase();
 await sql.transaction([
  sql.query('INSERT INTO organizations(id,name) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',[ORG,NAME]),
  sql.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE',[ORG]),
  sql.query('UPDATE monitored_wallets SET enabled=false WHERE organization_id=$1',[ORG]),
  sql.query('INSERT INTO monitored_wallets(organization_id,address,policy,enabled,next_scan_at) VALUES($1,$2,$3::jsonb,$4,now()) ON CONFLICT(organization_id,address) DO UPDATE SET policy=EXCLUDED.policy,enabled=EXCLUDED.enabled,next_scan_at=now()',[ORG,wallet,JSON.stringify(policy),enabled])
 ]);
}
export async function hostedState(){
 const sql=connectDatabase();
 const rows=await sql.query('SELECT address,policy,next_scan_at,enabled FROM monitored_wallets WHERE organization_id=$1 ORDER BY enabled DESC,next_scan_at DESC LIMIT 1',[ORG]);
 if(!rows.length)return {running:false,last:null};
 const row=rows[0];
 return {running:row.enabled,wallet:row.address,policy:row.policy,nextScanAt:row.next_scan_at,last:await databaseStore(sql).load(row.address)};
}
export async function stopHostedMonitor(){
 const sql=connectDatabase();await sql.query('UPDATE monitored_wallets SET enabled=false WHERE organization_id=$1',[ORG]);
}
export async function hostedTick({sql=connectDatabase(),storeFactory=databaseStore,monitor=monitorOnce,explain=explainScan}={}){
 // Advance schedule atomically before processing: concurrent ticks cannot claim the same job.
 const rows=await sql.query(`WITH due AS (
 SELECT id FROM monitored_wallets WHERE organization_id=$1 AND enabled AND next_scan_at<=now() ORDER BY next_scan_at LIMIT 1 FOR UPDATE SKIP LOCKED
 ) UPDATE monitored_wallets w SET next_scan_at=now()+make_interval(secs=>GREATEST(w.interval_seconds,300)) FROM due WHERE w.id=due.id RETURNING w.address,w.policy`,[ORG]);
 if(!rows.length)return {processed:0};
 const row=rows[0],store=storeFactory(sql);
 const previous=await store.load(row.address);
 const scan=await monitor({wallet:row.address,policy:row.policy,previous});
 scan.brief=scan.events.length||!previous?.brief?await explain(scan):previous.brief;
 const day=new Date(scan.at).toISOString().slice(0,10);
 if(previous?.report?.briefDay!==day)scan.report.dailyBrief=digest(scan,row.policy);
 scan.report.briefDay=day;
 await store.save(row.address,scan,row.policy);
 const delivery=await dispatch(scan);
 if(delivery)return {processed:1,events:scan.events.length,delivery};
 return {processed:1,events:scan.events.length};
}
