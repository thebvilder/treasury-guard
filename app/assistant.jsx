'use client';
import {useState,useRef,useEffect} from 'react';
import {answerQuestion,classifyQuestion,blockedQuestion,intents,contextualQuestion} from '../src/assistant.mjs';
const prompts=['Can I cover payroll?','How much can I spend?','Can I spend $1,500?','What if USDC drops by 10%?','Why am I at risk?','Where does the data come from?'];
export default function Assistant({scan,token}){
 const [question,setQuestion]=useState(''),[messages,setMessages]=useState([]),[busy,setBusy]=useState(false),[open,setOpen]=useState(true),[useAI,setUseAI]=useState(false);
 const generation=useRef(0),previous=useRef(''),request=useRef(null);
 const log=useRef(null);
 const snapshot=scan?.demo?'demo:'+scan.step:scan?.at??'loading';
 useEffect(()=>{generation.current++;request.current?.abort();previous.current='';setMessages([]);setBusy(false)},[snapshot]);
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[messages,busy]);
 async function ask(q){
  q=q.trim();if(!q||q.length>240||busy||!scan)return;
  setQuestion('');setBusy(true);const version=generation.current;
  setMessages(m=>[...m.slice(-10),{role:'user',text:q}]);
  const resolved=contextualQuestion(q,previous.current);previous.current=resolved;
  let intent=classifyQuestion(resolved),source='Verified calculations',note='';
  if(useAI&&(scan.demo||token)&&intent==='help'&&!blockedQuestion(resolved)){
   try{
    const controller=new AbortController();request.current=controller;const timeout=setTimeout(()=>controller.abort(),8000);
    try{const res=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json',...(!scan.demo&&token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({question:resolved,demo:scan.demo===true}),signal:controller.signal});
    if(res.ok){const body=await res.json();if(intents.includes(body.intent)){intent=body.intent;source=body.source;note=body.note??'';}}}finally{clearTimeout(timeout)}
   }catch{note='AI interpretation unavailable. Local answers remain available.';}
  }
  if(version!==generation.current)return;
  setMessages(m=>[...m,{role:'assistant',text:answerQuestion(resolved,scan,{intent})+(note?' '+note:''),source}]);setBusy(false);
 }
 return <section id="assistant" className="panel assistant-panel"><div className="section-head"><div className="assistant-heading"><span className="assistant-icon" aria-hidden="true">✦</span><div><p className="eyebrow">YOUR TREASURY ASSISTANT</p><h3>Ask Treasury Guard</h3></div></div><button className="assistant-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'Hide':'Open chat'}</button></div>{open&&<><p className="assistant-intro">Ask about your payroll, spending, reserves, asset allocation, price shocks, or where the numbers come from. Follow-up questions work for spending and price scenarios.</p><div className="assistant-context"><span className="chain-dot"/>{scan?.demo?'Demo data · Verified calculations':scan?'Last wallet check · Read-only':'Waiting for data'}</div><div className="assistant-messages" ref={log} aria-live="polite">{messages.map((m,i)=><div className={'chat-message '+m.role} key={i}><strong>{m.role==='user'?'You':'Treasury Guard'}</strong><p>{m.text}</p>{m.source&&<small>{m.source}</small>}</div>)}{busy&&<p>Checking your numbers…</p>}</div><div className="chat-prompts">{prompts.map(p=><button key={p} disabled={busy||!scan} onClick={()=>ask(p)}>{p}</button>)}</div><div className="assistant-opt-in"><label><input type="checkbox" checked={useAI} onChange={e=>setUseAI(e.target.checked)}/> Use AI interpretation for unclear questions</label><small>Optional Groq processing; do not send private information. Limited public daily quota.</small></div><form className="chat-form" onSubmit={e=>{e.preventDefault();ask(question)}}><label><span>Ask a question</span><input value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about your payroll, alerts or holdings…" maxLength={240} disabled={busy||!scan}/></label><button disabled={busy||!scan||!question.trim()}>Ask</button></form><small className="assistant-note">{scan?.demo?'Demo figures are simulated. Known questions are answered locally; AI interpretation is optional.':'Answers are grounded in the last scan. Only an unclear question is sent to Groq when enabled.'} Not investment advice. No transactions.</small></>}</section>
}
