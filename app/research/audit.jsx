import results from '../../research/results.json';
import styles from './study.module.css';
export default function Audit({rows}){
 return <section id="audit">
  <small>VALIDATION · RESEARCH ONLY</small>
  <h2>Can we catch the first drop?</h2>
  <p>The original watch needed a fresh move below $0.995. The candidate starts or renews a seven-day watch on a daily mark from $0.98 to below $0.984. Both aim to anticipate a later drop below $0.98. Neither sends customer alerts.</p>
  {results.map(({baseline:a,candidate:b},i)=><div key={i}>
   <h3>{['Original data · used for tuning','2026 through Dec 11 · same assets','2022–25 · seven other assets'][i]}</h3>
   <small>{b.marks} daily marks · original → candidate</small>
   <div className={styles.entry}><span>Crossings anticipated</span><strong>{a.hits} → {b.hits} of {b.events}</strong></div>
   <div className={styles.entry}><span>After seven days at or above $0.98</span><strong>{a.early} → {b.early} of {b.starts}</strong></div>
   <div className={styles.entry}><span>Expired watches</span><strong>{a.expired} → {b.expired}</strong></div>
   <small>Unresolved watches · {a.unresolved} → {b.unresolved}</small>
  </div>)}
  <p>On additional assets the candidate reduced noise but caught fewer drops following seven stable days. It missed both 2026 crossings. We retained it for observation only.</p>
  <h3>Hourly cross-check · TUSD/USDT</h3>
  <p>Across 1,440 Binance hourly closes in January and February 2024, the candidate anticipated nine of ten crossings but missed the first. These are repeated moves on one market quoted in USDT. They do not establish 90% predictive accuracy.</p>
  <details><summary style={{cursor:'pointer'}}>Inspect the original 15 misses</summary>
   {rows.flatMap(r=>r.events.filter(e=>!e.lead).map(e=><div className={styles.entry} key={r.key+e.date}><span>{e.date} · {r.key}</span><span>${e.previous.toFixed(5)} → ${e.price.toFixed(5)}</span><strong>{e.reason}</strong></div>))}
  </details>
  <p><a href="https://github.com/thebvilder/treasury-guard/tree/main/research">Inspect data and methods ↗</a></p>
 </section>;
}
