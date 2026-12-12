import {benchmark} from './evidence.mjs';
const day=86400000;
export function timing(records,commits={}){
 const ordered=[...records].sort((a,b)=>a.day.localeCompare(b.day));
 if(!ordered.length)throw Error('Empty series');
 const data={},keys=ordered[0].keys;
 for(const r of ordered){
  if(data[r.day]||r.day!==new Date(Date.parse(r.label)+day).toISOString().slice(0,10)||
    r.keys.join()!==keys.join()||r.prices.length!==keys.length||
    new Date(r.recordedAt).toISOString().slice(0,10)!==r.day)throw Error('Invalid observation');
  data[r.day]=r.prices;
 }
 return [null,.984].map(threshold=>{
  const stats={threshold,onTime:0,late:0,unverified:0,missed:0,expired:0,unresolved:0,events:[]};
  for(const [i,key] of keys.entries()){
   const {events,signals}=benchmark(data,i,threshold);
   stats.expired+=signals.filter(s=>s.outcome==='expired').length;
   stats.unresolved+=signals.filter(s=>s.outcome==='unknown').length;
   for(const event of events){
    const mark=Date.parse(event.date)-day;
    const warning=event.lead?new Date(Date.parse(event.date)-day*event.lead).toISOString().slice(0,10):null;
    const recorded=Date.parse(ordered.find(r=>r.day===warning)?.recordedAt);
    const commit=Date.parse(commits[warning]);
    const state=!warning?'missed':recorded>=mark?'late':
     !Number.isFinite(commit)||commit<recorded?'unverified':commit>=mark?'late':'onTime';
    stats[state]++;
    stats.events.push({key,warning,label:new Date(mark).toISOString().slice(0,10),state});
   }
  }
  return stats;
 });
}
