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
  <div className="section-head"><div><p className="eyebrow">PROTECTED RESERVES</p><h3>Keep payroll money set aside</h3></div><span className="mini-tag">Policy simulation</span></div>
  <p>Set a minimum reserve and test whether a proposed expense would put payroll at risk. No money is actually locked, moved or spent.</p>
  <div className="protection-metrics"><div><small>Set aside for payroll (simulated)</small><strong>{money(plan.designated)}</strong></div><div><small>Amount above minimum reserve</small><strong>{money(plan.headroom)}</strong></div><div><small>Reserve shortfall</small><strong className={plan.gap>0?'critical-text':''}>{money(plan.gap)}</strong></div></div>
  <div className="protection-bar" aria-label="Designated and excess payroll funds"><span style={{width:(plan.available>0?plan.designated/plan.available*100:0)+'%'}}/></div>
  <div className="protection-legend"><span>Designated payroll funds</span><span>Above reserve minimum</span></div>
  <form className="protection-form" onSubmit={e=>e.preventDefault()}><label>Required payroll reserve (USD)<input inputMode="decimal" value={target} onChange={e=>{setTarget(e.target.value);setApproved(false)}}/></label><label>Proposed expense from payroll funds (USD)<input inputMode="decimal" value={payment} onChange={e=>{setPayment(e.target.value);setApproved(false)}}/></label></form>
  <div className="chat-prompts"><button onClick={()=>{setPayment('500');setApproved(false)}}>Test $500 expense</button><button onClick={()=>{setPayment('1500');setApproved(false)}}>Test $1,500 expense</button></div>
  <div className={'protection-decision '+(eligible?'allowed':plan.decision==='blocked'?'blocked':'')} aria-live="polite"><div className="section-head"><strong>{plan.decision==='review'?'PASS — ready for human review':plan.decision==='blocked'?'BLOCK — policy would reject this expense':'Check required'}</strong><span className="mini-tag">No transaction</span></div><p>{plan.reason}</p>{plan.remaining!==undefined&&<div className="protection-result"><span>Payroll funds after proposed payment</span><strong>{money(plan.remaining>=0?plan.remaining:null)}</strong></div>}{eligible&&scan?.demo&&<button className="protection-approve" onClick={()=>setApproved(true)} disabled={approved}>{approved?'Demo approval recorded':'Simulate finance-team approval'}</button>}{approved&&eligible&&<small>Approval simulated only. Balances remain unchanged.</small>}</div>
  <small>Policy preview only. Actual enforcement would require an audited wallet or smart-contract integration. A reserved dollar value can still fall as market prices change. The plan is not saved or applied to your wallet.</small>
 </section>
}
