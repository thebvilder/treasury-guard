import {readFileSync,writeFileSync} from 'node:fs';
import {score,tune} from '../src/audit.mjs';
const base=JSON.parse(readFileSync(new URL('../research/marks.json',import.meta.url)));
const threshold=tune(base).threshold;
if(threshold!==.984)throw Error('Frozen candidate changed');
const raw=JSON.parse(readFileSync(process.argv[2]));
function subset(keys,start,end){
 const data={};
 for(const {date,prices} of raw){
  const day=new Date(date*1000).toISOString().slice(0,10);
  if(day>=start&&day<=end)data[day]=keys.map(k=>prices[k]??null);
 }
 return {keys,data};
}
const extra=['binance-usd','gemini-dollar','neutrino','paxos-standard','magic-internet-money','nusd','liquity-usd'];
const sets=[base,subset(base.keys,'2026-01-01','2026-12-11'),subset(extra,'2022-01-01','2025-12-31')];
if(process.argv.includes('--archive'))sets.slice(1).forEach((s,i)=>writeFileSync('research/holdout'+i+'.json',JSON.stringify(s)));
console.log(JSON.stringify(sets.map(s=>({keys:s.keys,baseline:score(s),candidate:score(s,threshold),
 byAsset:s.keys.map((k,i)=>{const single={keys:[k],data:Object.fromEntries(Object.entries(s.data).map(([d,p])=>[d,[p[i]]]))};return [k,score(single),score(single,threshold)]})})),null,2));
