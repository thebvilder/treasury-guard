import {readFileSync} from 'node:fs';
import {benchmark} from '../src/evidence.mjs';
const groups=['marks','holdout1'].map(name=>JSON.parse(readFileSync(new URL('../research/'+name+'.json',import.meta.url))));
const keys=groups.flatMap(g=>g.keys);
const now=new Date(),day=now.toISOString().slice(0,10);
const label=new Date(now-86400000).toISOString().slice(0,10);
const source=JSON.parse(readFileSync(process.argv[2]));
const latest=source.find(d=>d.date===Date.parse(label)/1000);
if(!latest)throw Error('Completed UTC day unavailable');
const data={};
for(const file of process.argv.slice(3)){
 const record=JSON.parse(readFileSync(file));
 if(record.day>=day||record.keys.join()!==keys.join())throw Error('Invalid history');
 data[record.day]=record.prices;
}
const prices=keys.map(k=>latest.prices[k]??null);
data[day]=prices;
const checks=keys.map((key,i)=>{
 const {events,signals}=benchmark(data,i,.984);
 return {key,openToday:signals.some(s=>s.date===day),hits:events.filter(e=>e.lead).length,
 missed:events.filter(e=>!e.lead).length,expired:signals.filter(s=>s.outcome==='expired').length,
 unresolved:signals.filter(s=>s.outcome==='unknown').length};
});
console.log(JSON.stringify({day,recordedAt:now.toISOString(),label,keys,prices,checks},null,2));
