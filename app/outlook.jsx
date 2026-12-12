'use client';
import Decision from './decision';
import {useState} from 'react';
import {outlook} from '../src/intelligence.mjs';
const usd=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const label=x=>x?'Day '+x.day+' · '+usd(x.gap)+' short':'Covered through day 365';
export default function Outlook({scan}){
 const [inputs,set]=useState(['14','30','0']);
 if(!scan?.report)return null;
 const payroll=scan.demo?10000:scan.payrollUsd;
 const b=scan.report.behaviour;
 const plan=outlook(scan.report,payroll,...inputs.map(x=>x===''?NaN:Number(x)));
 return <section className="panel" style={{padding:22,marginBottom:18}}>
  <p className="eyebrow">{scan.demo?'DEMO':'READ ONLY'} · PAYMENT OUTLOOK</p>
  <h3>When would reserves fall short?</h3>
  <p>From the scan date, assume {Number.isFinite(payroll)?usd(payroll):'unknown'} per payroll, fixed prices and no inflows. Only the payments below are included. Changes stay in this session.</p>
  <div style={{display:'flex',flexWrap:'wrap',gap:16,margin:'16px 0'}}>
   {['Days until next payroll','Days between payrolls','Other spend today (USD)'].map((name,i)=><label key={name}>{name}
    <input style={{display:'block',width:'100%',padding:10,marginTop:5,background:'var(--bg)',color:'inherit',border:'1px solid var(--line)',borderRadius:8}} type="number" min={i===1?1:0} max={i===2?undefined:365} step={i===2?0.01:1} value={inputs[i]} onChange={e=>set(inputs.map((v,j)=>i===j?e.target.value:v))}/>
   </label>)}
  </div>
  <div aria-live="polite">{plan?<><p>Current prices · {label(plan.base)}</p><p>Hypothetical price drop · {label(plan.stress)}</p><strong>{plan.action}</strong></>:<p>Check reserve pricing, payroll, whole-day intervals and nonnegative spending.</p>}</div>
  <Decision scan={scan} payroll={payroll} args={inputs.map(x=>x===''?NaN:Number(x))}/>
  <hr style={{border:'1px solid var(--line)',margin:'18px 0'}}/>
  <h3>Wallet activity</h3>
  <p>{scan.demo?'Behaviour checks require live monitoring.':b?.median==null?'Learning typical SOL changes. Requires 12 prior intervals of 4–10 minutes in continuous monitoring.':(b.unusual?'Unusual decline. Check approved transfers and fees. ':'')+'SOL change '+(-b.drop).toFixed(4)+' · Median absolute change '+b.median.toFixed(4)+' SOL. Balance movements alone cannot establish a loss.'}</p>
 </section>;
}
