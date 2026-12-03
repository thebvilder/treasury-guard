'use client';
import {useState,useRef,useEffect} from 'react';
import {answerQuestion,classifyQuestion,blockedQuestion,intents} from '../src/assistant.mjs';
const prompts=['Can I cover payroll?','Why am I at risk?','What if SOL drops by 20%?','What should I review?'];
export default function Assistant({scan,token}){
 const [question,setQuestion]=useState(''),[messages,setMessages]=useState([]),[busy,setBusy]=useState(false),[open,setOpen]=useState(true);
 const generation=useRef(0);
 const snapshot=scan?.demo?'demo:'+scan.step:scan?.at??'loading';
 useEffect(()=>{generation.current++;setMessages([]);setBusy(false)},[snapshot]);
 async function ask(q){
  q=q.trim();if(!q||q.length>240||busy||!scan)return;
  setQuestion('');setBusy(true);const version=generation.current;
  setMessages(m=>[...m.slice(-10),{role:'user',text:q}]);
  let intent=classifyQuestion(q),source='Verified calculations';
  if(!scan.demo&&token&&!blockedQuestion(q)){
   try{
    const res=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({question:q})});
    if(res.ok){const body=await res.json();if(intents.includes(body.intent)){intent=body.intent;source=body.source;}}
   }catch{}
  }
  if(version!==generation.current)return;
  setMessages(m=>[...m,{role:'assistant',text:answerQuestion(q,scan,{intent}),source}]);setBusy(false);
 }
 return <section id="assistant" className="panel assistant-panel"><div className="section-head"><div className="assistant-heading"><span className="assistant-icon" aria-hidden="true">✦</span><div><p className="eyebrow">YOUR TREASURY ASSISTANT</p><h3>Ask Treasury Guard</h3></div></div><button className="assistant-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'Hide':'Open chat'}</button></div>{open&&<><p className="assistant-intro">Ask a question about your latest treasury check. I'll explain the numbers in plain English.</p><div className="assistant-context"><span className="chain-dot"/>{scan?.demo?'Demo data · Verified calculations':scan?'Last wallet check · Read-only':'Waiting for data'}</div><div className="assistant-messages" aria-live="polite">{messages.map((m,i)=><div className={'chat-message '+m.role} key={i}><strong>{m.role==='user'?'You':'Treasury Guard'}</strong><p>{m.text}</p>{m.source&&<small>{m.source}</small>}</div>)}{busy&&<p>Checking your numbers…</p>}</div><div className="chat-prompts">{prompts.map(p=><button key={p} disabled={busy||!scan} onClick={()=>ask(p)}>{p}</button>)}</div><form className="chat-form" onSubmit={e=>{e.preventDefault();ask(question)}}><label><span>Ask a question</span><input value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about your payroll, alerts or holdings…" maxLength={240} disabled={busy||!scan}/></label><button disabled={busy||!scan||!question.trim()}>Ask</button></form><small className="assistant-note">{scan?.demo?'Demo answers use verified calculations without a live AI request.':'In private preview, your question may be sent to Groq for classification. Do not enter private information.'} Not investment advice. No transactions.</small></>}</section>
}
