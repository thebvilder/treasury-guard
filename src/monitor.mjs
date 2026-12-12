import {observe} from './intelligence.mjs';
import {scanTreasury} from './treasury.mjs';
import {assessLiquidity} from './liquidity.mjs';
export const alertKey=a=>JSON.stringify([a.code,a.asset??null]);
export async function monitorOnce({wallet,policy,previous=null,scanner=scanTreasury,liquidity=assessLiquidity,now=()=>new Date().toISOString()}){
 if(previous?.wallet && previous.wallet!==wallet)previous=null;
 const snapshot=await scanner(wallet,policy);
 const behaviour=observe(wallet,snapshot,previous);
 const report=behaviour?{...snapshot,behaviour}:snapshot;
 const depth=await liquidity(report.positions);
 const alerts=[...report.alerts,...depth.alerts];
 if(behaviour?.unusual)alerts.push({code:'UNUSUAL_SOL_DROP',severity:'warning',asset:'native-sol',drop:behaviour.drop});
 const active=new Map(alerts.map(a=>[alertKey(a),a]));
 const before=new Map((previous?.alerts??[]).map(a=>[alertKey(a),a]));
 const events=[];
 for(const [key,a] of active){
  const old=before.get(key);
  if(!old||old.severity!==a.severity)events.push({type:old?'severity_changed':'opened',key,alert:a,at:now()});
 }
 for(const [key,a] of before){
  if(active.has(key))continue;
  // Failure to observe does not resolve an alert.
  if(a.code==='UNUSUAL_SOL_DROP'&&behaviour?.median==null){active.set(key,a);continue;}
  if(a.code==='POOL_DEPTH_EXPOSURE' && (report.positions??[]).some(p=>p.id===a.asset&&p.units>0) && !depth.results.some(r=>r.asset===a.asset&&r.status==='observed')){active.set(key,a);continue;}
  if(a.code==='CONCENTRATION'&&report.incomplete){active.set(key,a);continue;}
  if(['PAYROLL_COVERAGE','PROJECTED_PAYROLL_SHORTFALL'].includes(a.code)&&report.reserveIncomplete){active.set(key,a);continue;}
  events.push({type:'resolved',key,alert:a,at:now()});
 }
 return {wallet,at:now(),report,liquidity:depth,alerts:[...active.values()],events};
}
