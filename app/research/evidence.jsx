import Audit from './audit';
import marks from '../../research/marks.json';
import checkpoint from '../../research/checkpoint.json';
import {benchmark} from '../../src/evidence.mjs';
import Check from './check';
import styles from './study.module.css';
export default function Evidence(){
 const rows=marks.keys.map((key,i)=>({key,...benchmark(marks.data,i)}));
 const signals=rows.flatMap(r=>r.signals),events=rows.flatMap(r=>r.events);
 const hits=events.filter(e=>e.lead);
 return <><section id="evidence">
  <small>FIELD TEST · SOLANA MAINNET</small>
  <h2>Did the treasury balances change?</h2>
  <p>12 December 2026 · {checkpoint.changed} of {checkpoint.balances.length} native SOL balances differed from the original sample at finalized slot {checkpoint.slot}. Matching balances can hide offsetting transfers.</p>
  <Check/>
  <h2>Would a small price drop have warned us?</h2>
  <p>Experimental rule · {rows.reduce((n,r)=>n+r.marks,0).toLocaleString('en-US')} daily prices across seven assets from 2022 through 2025. A move below $0.995 opens a seven-day watch. A later move below $0.98 counts as a hit. Direct jumps below $0.98 count as missed crossings.</p>
  <h3>{hits.length} of {events.length} crossings had advance warning</h3>
  <p>{signals.length} warnings · {signals.filter(s=>s.outcome==='expired').length} expired without a crossing · {signals.filter(s=>s.outcome==='unknown').length} unresolved. The rule missed USDC in March 2023. It remains disabled for live notifications.</p>
  {rows.map(r=><details key={r.key}><summary style={{cursor:'pointer'}}>{r.key} · {r.signals.length} warnings · {r.events.filter(e=>e.lead).length} of {r.events.length} crossings anticipated</summary>
   <p>{r.marks} valid daily marks</p>
   {r.events.map(e=><div key={e.date} className={styles.entry}><span>{e.date} · ${e.price.toFixed(4)}</span><strong>{e.lead?e.lead+' days ahead':'Missed'}</strong></div>)}</details>)}
  <p>These are price observations from one historical feed. Repeated crossings can belong to a single incident. Missing dates interrupt the test. Daily marks may miss intraday moves or contain pricing errors. This test measures neither company failures nor prevented losses.</p>
  <a href="https://stablecoins.llama.fi/stablecoinprices">DeFiLlama source ↗</a> · <a href="https://github.com/thebvilder/treasury-guard/tree/main/research">Download evidence ↗</a>
 </section><Audit rows={rows}/></>;
}
