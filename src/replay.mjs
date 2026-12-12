import { evaluate } from './risk.mjs';
import { isAddress } from './solana.mjs';

// Each row is a complete daily close, timestamped in UTC seconds.
// Freeze policy before the test. Do not backfill missing observations.
export function replayCoverage(rows, policy, horizonDays=30) {
  if (!Number.isSafeInteger(horizonDays) || horizonDays<1 || !(policy.payrollUsd>0))
    throw Error('Need a positive horizon and payroll');
  const episodes=[];
  let active=null, previous=null;
  const timeline=rows.map(({time,assets})=>{
    if (!Number.isSafeInteger(time) || time<0 || (previous!==null && time<=previous))
      throw Error('Expected strictly increasing UTC seconds');
    if (previous!==null && time-previous!==86400) active=null;
    previous=time;
    const {coverage,stressedCoverage,alerts,incomplete}=evaluate(assets,policy);
    const state=assets.length===0 || incomplete || coverage===null ? 'unknown' :
      coverage<policy.minPayrollCoverage ? 'breach' :
      stressedCoverage<policy.minPayrollCoverage ? 'warning' : 'clear';
    if (state==='unknown') active=null;
    if (active) {
      const days=(time-active.start)/86400;
      if (state==='breach') {
        Object.assign(active,{outcome:'breach',leadDays:days});
        active=null;
      } else if (days===horizonDays) {
        active.outcome='no breach within horizon';
        active=null;
      }
    }
    if (!active && state==='warning') {
      active={start:time,outcome:'unresolved'};
      episodes.push(active);
    }
    return {time,state,coverage,stressedCoverage,alerts};
  });
  return {timeline,episodes};
}

export function screenNative(rows) {
  const wallets=new Set(), flags=[];
  let observations=0;
  for (const {wallet,events} of rows) {
    if (!isAddress(wallet) || wallets.has(wallet)) throw Error('Invalid or duplicate wallet');
    wallets.add(wallet);
    const seen=new Set();
    for (const {time,slot,signature,before,after} of events) {
      if (![time,slot,before,after].every(n=>Number.isSafeInteger(n)&&n>=0)
        || !signature || seen.has(signature)) throw Error('Invalid or duplicate observation');
      seen.add(signature);
      observations++;
      const decrease=before-after;
      if (decrease>=1e9 && decrease>=before/4)
        flags.push({wallet,time,slot,signature,before,after,percent:100*decrease/before});
    }
  }
  flags.sort((a,b)=>a.slot-b.slot);
  return {wallets:wallets.size,observations,flaggedWallets:new Set(flags.map(f=>f.wallet)).size,flags};
}
