'use client';
import {useState,useEffect} from 'react';
import {assess,summarize} from '../../src/pilot.mjs';
import s from './pilot.module.css';

const money=c=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const iso=()=>new Date().toISOString();
const calls={covered:'Covered',short:'Shortfall',unknown:'Unable to verify'};
function Choice({label,options=calls,onPick}){
 return <label>{label}<select required defaultValue="" onChange={e=>onPick(e.target.value)}><option value="">Select…</option>{Object.entries(options).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>;
}
export default function Pilot(){
 const [key,reset]=useState(0),[records,save]=useState([]);
 const r=summarize(records);
 const [ready,setReady]=useState(false);
 useEffect(()=>setReady(true),[]);
 return <main className={s.main}>
 <a href="/">← Treasury Guard</a><small>READ ONLY · PRIVATE PILOT</small>
 <h1>Can we afford this payment?</h1>
 <p>Use settled USD amounts only. No future deposits, credit or price changes are assumed. This check cannot authorize payments.</p>
 <p>Calculations stay in this tab. Reloading clears the log. Use anonymous figures. Never enter credentials. Download your review log before leaving.</p>
 {ready&&<Case key={key} index={records.length+1} finish={record=>{save([...records,record]);reset(key+1)}}/>}
 {records.length>0&&<section aria-live="polite"><h2>Session review</h2>
 <p>{r.scored} of {r.total} paired decisions scored · {r.unsafe} independently marked short · {r.changed} reported action changes.</p>
 <p>Errors before / with the tool · {r.baselineWrong} / {r.guardWrong}. False reassurances · {r.falseClear}. False alarms · {r.falseAlarm}.</p>
 {r.falseClear>0&&<strong>Pause the pilot and investigate each false reassurance.</strong>}
 {!r.unsafe&&<p>Shortfall detection remains untested.</p>}
 <p>Operator-entered labels are unverified. Unscored cases stay in the log. Reviewers should reconcile against source records before seeing the result.</p>
 <a download="treasury-pilot.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({records,summary:r},null,2))}>Download review log without amounts ↓</a></section>}
 </main>;
}
function Case({index,finish}){
 const [baseline,setBase]=useState(''),[review,update]=useState(null),[error,setError]=useState('');
 const [count,setCount]=useState(1),[label,setLabel]=useState(''),[changed,setChanged]=useState(''),[outcome,setOutcome]=useState('');
 function check(e){
  e.preventDefault();
  const f=Object.fromEntries(new FormData(e.currentTarget));
  try{
   const bills=Array.from({length:count},(_,i)=>({date:f['date'+i],usd:f['usd'+i]}));
   const result=assess({...f,bills});
   update({result,at:iso(),baseline,seconds:Number(f.seconds),start:f.start,end:f.end});
  }catch(err){setError(err.message)}
 }
 const result=review?.result;
 return <section><small>CASE {index}</small>
 {!review?<form autoComplete="off" onSubmit={check}>
 <h2>1 · Record your initial judgment</h2>
 <p>Check the same period using your usual process first. Include all bills due through the end date and the minimum balance you want to keep.</p>
 <div className={s.grid}>
 <Choice label="Expected coverage after payment" onPick={setBase}/>
 <label>Time spent deciding (seconds)<input name="seconds" required type="number" min="0" max="86400"/></label>
 </div>
 <h2>2 · Check the numbers</h2>
 <div className={s.grid}>
 <label>Payment date<input type="date" name="start" required/></label>
 <label>Cover bills through<input type="date" name="end" required/></label>
 {Object.entries({available:'Available USD before payment',payment:'Payment including fees',floor:'Minimum balance to keep'}).map(([k,v])=><label key={k}>{v}<input required inputMode="decimal" name={k} defaultValue={k==='floor'?'0':''}/></label>)}
 </div>
 <p>Enter each obligation once. Exclude the proposed payment and the minimum balance.</p>
 {Array.from({length:count},(_,i)=><div className={s.grid} key={i}><label>Bill {i+1} due<input required type="date" name={'date'+i}/></label><label>Bill {i+1} USD<input required inputMode="decimal" name={'usd'+i}/></label></div>)}
 <button type="button" disabled={count>=100} onClick={()=>setCount(count+1)}>+ Add bill</button>
 {count>1&&<button type="button" onClick={()=>setCount(count-1)}>Remove last</button>}
 <label><input name="verified" type="checkbox" required/> I checked accessible funds and included all obligations for this period.</label>
 <p role="alert">{error}</p><button className={s.primary}>Check payment</button>
 </form>:<form onSubmit={e=>{e.preventDefault();finish({id:index,baseline:review.baseline,baselineSeconds:review.seconds,guard:result.call,assessedAt:review.at,reviewedAt:iso(),label,changed,outcome})}}>
 <div aria-live="polite"><h2>{result.first?'Shortfall on '+result.first:'Covered through '+review.end}</h2>
 <p>Before payment · {money(result.before)} after bills and minimum balance.</p>
 <h2>{money(Math.abs(result.balance))} {result.first?'short by period end':'remaining above minimum'}</h2>
 <p>{result.before<0?'Existing commitments already exceed available funds. Reconcile the gap before spending.':'Maximum payment under these assumptions · '+money(result.limit)}</p></div>
 <h2>3 · Review independently</h2>
 <p>Use a second reviewer’s assessment recorded separately before seeing this result. Keep unknown outcomes unscored.</p>
 <Choice label="Independent coverage assessment" onPick={setLabel}/>
 <Choice label="Did the decision change?" options={{yes:'Yes',no:'No',unknown:'Unknown'}} onPick={setChanged}/>
 <Choice label="Actual outcome" options={{settled:'Settled without a gap',gap:'Shortfall observed',cancelled:'Payment deferred or canceled',unknown:'Pending or unknown'}} onPick={setOutcome}/>
 <button className={s.primary}>Save locally and start next case</button></form>}
 <button type="button" onClick={()=>finish({id:index,baseline:review?.baseline||baseline,guard:result?.call||'unknown',label:'unknown',outcome:'excluded',at:iso()})}>Log as unscored and restart</button>
 </section>;
}
