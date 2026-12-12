import {readFileSync} from 'node:fs';
import {replayCoverage} from '../src/replay.mjs';
const prices=JSON.parse(readFileSync(new URL('../research/usdc-2023.json',import.meta.url)));
const policy={payrollUsd:10000,minPayrollCoverage:1,maxConcentration:0.6};
const date=t=>new Date(t*1000).toISOString().slice(0,10);
for (const units of [10100,10300,10500,12000]) {
  const rows=Object.entries(prices).map(([day,priceUsd])=>({
    time:Date.parse(day)/1000,
    assets:[{id:'USDC',units,priceUsd,payrollEligible:true,shock:0.15}]
  }));
  const {timeline,episodes}=replayCoverage(rows,policy);
  const warnings=timeline.filter(d=>d.state==='warning');
  const breaches=timeline.filter(d=>d.state==='breach');
  const hits=episodes.filter(e=>e.outcome==='breach');
  console.log({units,warningDays:warnings.length,breaches:breaches.map(b=>date(b.time)),
    minimumReserveUsd:(Math.min(...timeline.map(d=>d.coverage))*policy.payrollUsd).toFixed(2),
    windows:episodes.length,unresolved:episodes.filter(e=>e.outcome==='unresolved').length,
    withoutBreach:episodes.filter(e=>e.outcome.startsWith('no breach')).length,
    hits:hits.map(h=>({start:date(h.start),leadDays:h.leadDays}))});
}
