'use client';
import {useState} from 'react';
import {replay} from '../../src/decisions.mjs';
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
  const crisis=replay(Object.fromEntries(Object.entries(prices).filter(([day])=>day>='2023-03-01'&&day<='2023-03-31')),units,10000);
  return <section id="crisis">
    <small>02 / SIMULATED PAYROLL · HISTORICAL PRICES</small>
    <h2>Would the warning have helped?</h2>
    <p>Compare a fixed USDC balance with a $10,000 payroll target using daily 2023 prices. A warning means a hypothetical 15% drop would push reserves below target. A breach means the daily price already put them below target.</p>
    <label>Reserve balance · {units.toLocaleString('en-US')} USDC
      <input type="range" min="10000" max="12500" step="100" value={units} onChange={e=>setUnits(Number(e.target.value))}/>
    </label>
    <h3>March 2023 · USDC depeg</h3>
    <p>Real daily prices applied to the simulated balance above. <a href="https://www.circle.com/pressroom/3-3-billion-of-usdc-reserve-risk-removed-dollar-de-peg-closes">Circle incident statement ↗</a></p>
    <svg viewBox="0 0 640 130" role="img" aria-label="March daily USDC price in dollars, from 0.95 to 1.01">
      <path d="M0 24H640" stroke="var(--muted)" strokeDasharray="5 5"/>
      <polyline points={crisis.points.map((p,i)=>[i*21+5,24+(1-p.value/units)*2000].join(',')).join(' ')} stroke="var(--green)" strokeWidth="3" fill="none"/>
    </svg>
    <small>March 1 – 31 UTC · Dashed line at $1</small>
    <p>Lowest balance ${crisis.low.value.toFixed(2)} on {crisis.low.day}. {crisis.first?'First day below target '+crisis.first.day+'. '+(crisis.recovery?'Back at target '+crisis.recovery.day+'.':'No recovery observed in March.'):'No daily breach in March.'}</p>
    <h3>Full year · 2023</h3>
    <div className={styles.strip} aria-hidden="true">{timeline.map(t=><i key={t.time} style={{background:'var(--'+({clear:'green',warning:'warning',breach:'danger'})[t.state]+')'}}/>)}</div>
    <div className={styles.entry}><span>Clear · {count('clear')} days</span><span>Warning · {count('warning')} days</span><span>Breach · {count('breach')} days</span></div>
    <p>Lowest coverage on {new Date(low.time*1000).toISOString().slice(0,10)} · ${(low.coverage*10000).toFixed(2)} available.</p>
    <p>{closed.filter(e=>e.outcome==='breach').length} of {closed.length} completed warning windows saw a breach within 30 days. {episodes.length-closed.length} unresolved. A persistent warning can start another window after 30 days. These windows measure exposure and cannot establish prediction accuracy.</p>
    <a href="https://stablecoins.llama.fi/stablecoinprices">DeFiLlama daily prices ↗</a>
  </section>;
}
