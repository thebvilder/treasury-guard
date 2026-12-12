import {benchmark} from './evidence.mjs';
export function score({keys,data},threshold=null){
 const rows=keys.map((key,i)=>({key,...benchmark(data,i,threshold)}));
 const events=rows.flatMap(r=>r.events),signals=rows.flatMap(r=>r.signals);
 const hits=events.filter(e=>e.lead).length;
 const expired=signals.filter(s=>s.outcome==='expired').length;
 const starts=rows.flatMap((r,i)=>r.events.filter(e=>Array.from({length:7},(_,n)=>data[new Date(Date.parse(e.date)-(n+1)*86400000).toISOString().slice(0,10)]?.[i]).every(v=>Number.isFinite(v)&&v>=.98)));
 return {starts:starts.length,early:starts.filter(e=>e.lead).length,threshold,marks:rows.reduce((s,r)=>s+r.marks,0),hits,events:events.length,expired,
   unresolved:signals.length-expired-hits,f1:2*hits/(hits+expired+events.length||1)};
}
export function tune(training){
 const baseline=score(training);
 return [.982,.984,.986,.988,.99,.992,.994,.995,.996,.997,.998].map(t=>score(training,t))
 .filter(r=>r.expired<=baseline.expired).sort((a,b)=>b.f1-a.f1||a.expired-b.expired)[0];
}

// Use a synthetic consecutive index to reuse the same state machine at hourly cadence.
export function hourly(prices,threshold){
 const data=Object.fromEntries(prices.map((v,i)=>[new Date(i*86400000).toISOString().slice(0,10),[v]]));
 const {signals,events}=benchmark(data,0,threshold,168);
 return {hits:events.filter(e=>e.lead).length,events:events.length,expired:signals.filter(s=>s.outcome==='expired').length,unresolved:signals.filter(s=>s.outcome==='unknown').length};
}
