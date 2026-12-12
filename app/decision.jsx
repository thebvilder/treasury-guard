'use client';
import {useState} from 'react';
import {compare} from '../src/decisions.mjs';
import styles from './decision.module.css';
const usd=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const gap=g=>g?'Day '+g.day+' · '+usd(g.gap)+' short':'Covered through day 365';
export default function Decision({scan,payroll,args}){
 const [blocked,set]=useState(0);
 const result=compare(scan.report,payroll,...args,blocked);
 if(!result)return null;
 const {before,after,disruption,unavailable,usdc,headroom,action}=result;
 const rows=[['Before spending',before.base],['After spending',after.base],['After spending and price shock',after.stress],['Shock and restricted access after spending',disruption.stress]];
 const brief=[scan.demo?'Treasury Guard · Fictional demo':'Treasury Guard · '+scan.report.observedAt,
  'Available reserves '+usd(scan.report.reserve)+' · USDC exposure '+usd(usdc),
  'Payroll '+usd(payroll)+' on day '+args[0]+', every '+args[1]+' days. No inflows.',
  'Spend today '+usd(args[2])+' · Restricted share '+blocked+'%',
  ...rows.map(([name,g])=>name+' — '+gap(g)),action].join('\n');
 return <div className={styles.box}>
  <h3>Payment impact · 365-day runway</h3>
  <p>After the proposed payment and price shock, the next payroll has {usd(Math.abs(headroom))} {headroom<0?'missing':'left over'}.</p>
  <p>{usd(usdc)} of {usd(scan.report.reserve)} in eligible reserves depends directly on USDC. <a href="/research#crisis">Replay the March 2023 depeg ↗</a></p>
  <label>Share inaccessible through a common provider · {blocked}%
   <input type="range" min="0" max="100" value={blocked} onChange={e=>set(Number(e.target.value))}/>
  </label>
  <p>Assume {usd(unavailable)} at current prices stays inaccessible for the year. The same fraction applies under stress. This is a manual scenario. Provider relationships are unverified.</p>
  <div aria-live="polite">{rows.map(([name,g])=><div key={name} className={styles.row}><span>{name}</span><strong>{gap(g)}</strong></div>)}
  <p>{action}</p></div>
  <details><summary>Executive briefing</summary><pre>{brief}</pre>
  <a download="treasury-brief.txt" href={'data:text/plain;charset=utf-8,'+encodeURIComponent(brief)}>Download briefing ↓</a></details>
 </div>;
}
