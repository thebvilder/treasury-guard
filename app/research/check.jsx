'use client';
import {useState} from 'react';
export default function Check(){
 const [status,set]=useState('');
 async function check(){
  set('Checking…');
  try{
   const res=await fetch('/api/evidence');
   if(!res.ok)throw Error();
   const r=await res.json();
   set(r.changed+' of '+r.count+' balances differ from the original sample at finalized slot '+r.slot+' · '+r.at);
  }catch{set('Fresh data unavailable. Only the archived result above is verified.')}
 }
 return <><button style={{background:'var(--green)',border:0,borderRadius:8,padding:12,color:'#10241f'}} disabled={status==='Checking…'} onClick={check}>Recheck 50 wallets</button>
 <p aria-live="polite">{status}</p><small>Public read only · Results may be cached for five minutes</small></>;
}
