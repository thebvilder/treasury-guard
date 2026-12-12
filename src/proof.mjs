import {evaluate} from './risk.mjs';
import {monitorOnce} from './monitor.mjs';
import {fallbackBrief} from './agent.mjs';
export async function replayProof(records){
 const policy={payrollUsd:600,minPayrollCoverage:1,maxConcentration:1};
 const output=[];
 let previous;
 for(const r of records){
  const age=Date.parse(r.at)-r.updated*1000;
  if(!Number.isFinite(age)||age<0||age>300000||!Number.isSafeInteger(r.lamports)||
    !Number.isSafeInteger(r.slot)||!Number.isFinite(r.usd)||r.usd<=0||
    (previous&&(previous.wallet!==r.wallet||r.slot<=previous.report.slot||Date.parse(r.at)<=Date.parse(previous.at))))throw Error('Invalid observation');
  const report=evaluate([{id:'native-sol',units:r.lamports/1e9,priceUsd:r.usd,payrollEligible:true,shock:0}],policy);
  const scan=await monitorOnce({wallet:r.wallet,previous,policy,now:()=>r.at,
   scanner:async()=>({...report,slot:r.slot,observedAt:r.at}),
   liquidity:async()=>({results:[],alerts:[]})});
  output.push({...r,value:report.reserve,gap:Math.max(0,600-report.reserve),events:scan.events.length,
   brief:fallbackBrief(scan).priorities[0]?.action??'No action triggered.'});
  previous=scan;
 }
 return output;
}
