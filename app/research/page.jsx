import Evidence from './evidence';
import {screenNative} from '../../src/replay.mjs';
import history from '../../research/native.json';
import funding from '../../research/first-funding.json';
import Study from './study';
import styles from './study.module.css';

export const metadata={title:'Historical replay | Treasury Guard'};
export default function Research(){
  const {flags,observations,wallets,flaggedWallets}=screenNative(history);
  const example=history.find(row=>row.wallet===funding.wallet);
  return <main className={styles.study}>
    <a href="/">← Treasury Guard</a>
    <h1>Historical replay</h1>
    <p>Research snapshot · 12 December 2026 · Read only</p>
    <section>
      <small>01 / SOLANA MAINNET</small>
      <h2>{flaggedWallets} of {wallets} wallets crossed the review threshold</h2>
      <p>We checked {observations} finalized transactions, up to three recent successful transactions per SPL Governance treasury. A single drop of at least 25% and 1 SOL qualifies. These balance changes can include planned spending or transfers between accounts.</p>
      <p>Only native SOL is included. This screen detects changes after execution. It cannot establish loss, intent or advance warning.</p>
      {flags.map(f=><div className={styles.entry} key={f.wallet+f.signature}>
        <a href={'https://explorer.solana.com/tx/'+f.signature}>{new Date(f.time*1000).toISOString().slice(0,10)} ↗</a>
        <span>{(f.before/1e9).toFixed(4)} → {(f.after/1e9).toFixed(4)} SOL</span>
        <strong>−{f.percent.toFixed(2)}%</strong>
      </div>)}
      <h3>What happened before the 5 SOL drop?</h3>
      <p>On 27 February 2024 one balance fell 83.24%. The same address had received 6 SOL about 28 hours earlier. The available history begins less than five days before the drop. We lack a full 30-day baseline and a record of planned payments.</p>
      {[funding,...example.events.slice().reverse()].map(e=><div key={e.signature} className={styles.entry}>
        <a href={'https://explorer.solana.com/tx/'+e.signature}>{new Date(e.time*1000).toISOString().slice(0,16).replace('T',' ')} UTC ↗</a>
        <span>{e.after>e.before?'+':''}{(e.after-e.before)/1e9} SOL</span>
      </div>)}
      <p>Dates link to transactions. We selected the first 50 system-owned native treasury addresses holding at least 0.1 SOL in governance key order. This excludes depleted wallets and can bias the results.</p>
    </section>
    <Evidence/>
    <Study/>
  </main>;
}
