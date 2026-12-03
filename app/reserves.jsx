'use client';
import {useState,useEffect} from 'react';
import {reservePlan} from '../src/reserves.mjs';
const money=n=>Number.isFinite(n)?n.toLocaleString('en-US',{style:'currency',currency:'USD'}):'Unknown';
export default function Reserves({scan}){
 const [target,setTarget]=useState('10000'),[payment,setPayment]=useState('1500'),[approved,setApproved]=useState(false);
 const snapshot=scan?.demo?'demo:'+scan.step:scan?.at??'loading';
 useEffect(()=>{setTarget(String(scan?.demo?10000:scan?.payrollUsd??10000));setApproved(false)},[snapshot]);
 const plan=reservePlan(scan?.report,target,payment);
 const eligible=plan.decision==='review';
 return <section id="protection" className="panel protection-panel">
  <div className="section-head"><div><p className="eyebrow">PROTECT STAFF PAY</p><h3>Keep money for your team</h3></div><span className="mini-tag">Practice only</span></div>
  <p>Choose how much money to keep for staff pay. Then see if you can afford a new expense. This is a test: no money is locked, moved or spent.</p>
  <div className="protection-metrics"><div><small>Set aside in this test</small><strong>{money(plan.designated)}</strong></div><div><small>Extra money in the pay fund</small><strong>{money(plan.headroom)}</strong></div><div><small>Money still needed</small><strong className={plan.gap>0?'critical-text':''}>{money(plan.gap)}</strong></div></div>
  <div className="protection-bar" aria-label="Money set aside and extra money"><span style={{width:(plan.available>0?plan.designated/plan.available*100:0)+'%'}}/></div>
  <div className="protection-legend"><span>Set aside for staff pay</span><span>Extra money</span></div>
  <form className="protection-form" onSubmit={e=>e.preventDefault()}><label>How much must you keep? (USD)<input inputMode="decimal" value={target} onChange={e=>{setTarget(e.target.value);setApproved(false)}}/></label><label>How much would you spend from this fund? (USD)<input inputMode="decimal" value={payment} onChange={e=>{setPayment(e.target.value);setApproved(false)}}/></label></form>
  <div className="chat-prompts"><button onClick={()=>{setPayment('500');setApproved(false)}}>Try spending $500</button><button onClick={()=>{setPayment('1500');setApproved(false)}}>Try spending $1,500</button></div>
  <div className={'protection-decision '+(eligible?'allowed':plan.decision==='blocked'?'blocked':'')} aria-live="polite"><div className="section-head"><strong>{plan.decision==='review'?'ENOUGH LEFT — ask for approval':plan.decision==='blocked'?'NOT ENOUGH LEFT — rule would stop this':'More information needed'}</strong><span className="mini-tag">No money moved</span></div><p>{({review:"You would still have enough to pay your team. A person must approve the expense.",blocked:plan.remaining<0?"You would spend more than the money in this fund.":"You would leave too little money to pay your team.",unknown:"We cannot check your staff pay money until its prices are known.",invalid:"Enter positive dollar amounts, with up to two decimal places."}[plan.decision]??plan.reason)}</p>{plan.remaining!==undefined&&<div className="protection-result"><span>Staff pay money left if you spend this</span><strong>{money(plan.remaining>=0?plan.remaining:null)}</strong></div>}{eligible&&scan?.demo&&<button className="protection-approve" onClick={()=>setApproved(true)} disabled={approved}>{approved?'Practice approval recorded':'Try approval (practice)'}</button>}{approved&&eligible&&<small>This is practice. Your money has not changed.</small>}</div>
  <small>This is a planning tool, not a real lock. Prices can still fall. Nothing is saved or applied to your wallet. Real protection would need a securely tested wallet integration.</small>
 </section>
}
