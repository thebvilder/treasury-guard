'use client';
import {useState} from 'react';
import prices from '../../research/usdc-2023.json';
import {replayCoverage} from '../../src/replay.mjs';
import styles from './study.module.css';

export default function Study(){
  const [units,setUnits]=useState(10300);
  const rows=Object.entries(prices).map(([day,priceUsd])=>({
    time:Date.parse(day)/1000,
    assets:[{id:'USDC',units,priceUsd,payrollEligible:true,shock:0.15}]
  }));
  const {timeline,episodes}=replayCoverage(rows,{payrollUsd:10000,minPayrollCoverage:1,maxConcentration:0.6});
  const low=timeline.reduce((a,b)=>a.coverage<b.coverage?a:b);
  const count=state=>timeline.filter(t=>t.state===state).length;
  const closed=episodes.filter(e=>e.outcome!=='unresolved');
  return <section>
    <small>02 / SIMULATED PAYROLL · HISTORICAL PRICES</small>
    <h2>Would the warning have helped?</h2>
    <p>Compare a fixed USDC balance with a $10,000 payroll target using daily 2023 prices. A warning means a hypothetical 15% drop would push reserves below target. A breach means the daily price already put them below target.</p>
    <label>Reserve balance · {units.toLocaleString('en-US')} USDC
      <input type="range" min="10000" max="12500" step="100" value={units} onChange={e=>setUnits(Number(e.target.value))}/>
    </label>
    <div className={styles.strip} aria-hidden="true">{timeline.map(t=><i key={t.time} style={{background:'var(--'+({clear:'green',warning:'warning',breach:'danger'})[t.state]+')'}}/>)}</div>
    <div className={styles.entry}><span>Clear · {count('clear')} days</span><span>Warning · {count('warning')} days</span><span>Breach · {count('breach')} days</span></div>
    <p>Lowest coverage on {new Date(low.time*1000).toISOString().slice(0,10)} · ${(low.coverage*10000).toFixed(2)} available.</p>
    <p>{closed.filter(e=>e.outcome==='breach').length} of {closed.length} completed warning windows saw a breach within 30 days. {episodes.length-closed.length} unresolved. A persistent warning can start another window after 30 days. These windows measure exposure and cannot establish prediction accuracy.</p>
    <a href="https://stablecoins.llama.fi/stablecoinprices">DeFiLlama daily prices ↗</a>
  </section>;
}
