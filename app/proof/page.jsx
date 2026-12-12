import {replayProof} from '../../src/proof.mjs';
import records from '../../research/proof.json';
import styles from '../research/study.module.css';
export const metadata={title:'Two scans, one alert | Treasury Guard'};
export default async function Proof(){
 const scans=await replayProof(records);
 return <main className={styles.study}>
  <a href="/">← Treasury Guard</a>
  <h1>Two scans, one alert</h1>
  <p>12 December 2026 · Recorded mainnet data · Illustrative $600 payroll target</p>
  <p>Only native SOL counts in this example. The target is fictional. The wallet owner’s obligations and total treasury value are unknown.</p>
  <a style={{overflowWrap:'anywhere'}} href={'https://explorer.solana.com/address/'+records[0].wallet}>{records[0].wallet} ↗</a>
  {scans.map((r,i)=><section key={r.slot}>
   <small>SCAN 0{i+1} / {r.at.slice(11,19)} UTC · FINALIZED SLOT {r.slot}</small>
   <h2>{r.lamports/1e9} SOL × ${r.usd.toFixed(2)} = ${r.value.toFixed(2)}</h2>
   <div className={styles.entry}><span>${r.gap.toFixed(2)} below target</span><strong>{r.events?'1 alert opened':'Still open · 0 new alerts'}</strong></div>
   <p>{r.brief}</p>
   <a href="https://www.coingecko.com/en/api/">Powered by CoinGecko API ↗</a> · Quote at {new Date(r.updated*1000).toISOString().slice(11,19)} UTC
  </section>)}
  <p>The same monitoring code compares both observations. This replay uses deterministic explanations. Configured monitoring can use AI to rank alerts. No funds move and no message was sent.</p>
  <a href="https://github.com/thebvilder/treasury-guard/blob/main/research/proof.json">Inspect original inputs ↗</a> · <a href="/research">See validation results →</a>
 </main>
}
