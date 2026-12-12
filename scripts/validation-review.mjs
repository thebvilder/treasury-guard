import {readFileSync} from 'node:fs';
import {benchmark} from '../src/evidence.mjs';
import {outlook} from '../src/intelligence.mjs';
const read=name=>JSON.parse(readFileSync(new URL('../research/'+name+'.json',import.meta.url)));
const day=86400000;
for(const file of ['marks','holdout0','holdout1']){
 const {keys,data}=read(file);
 const dates=Object.keys(data).sort();
 const starts=new Set();
 const outcomes={};
 for(const rule of [null,.984]){
  let hits=0,late=0,early=0,total=0,first=0,firstEarly=0;
  for(let i=0;i<keys.length;i++){
   const {events}=benchmark(data,i,rule);
   for(const e of events){
    const t=Date.parse(e.date);
    const clean=Array.from({length:7},(_,j)=>data[new Date(t-(j+1)*day).toISOString().slice(0,10)]?.[i]).every(v=>Number.isFinite(v)&&v>=.98);
    if(clean){first++;starts.add(t);}
    total++;
    if(!e.lead)continue;
    hits++;
    // A completed D mark retrieved at noon UTC on D+1 has a 36-hour delay.
    if(e.lead*24<=36){late++;continue;}
    early++;
    if(clean)firstEarly++;
   }
  }
  outcomes[rule??'original']={total,hits,late,early,first,firstEarly};
 }
 let windows=0,empty=0;
 for(let t=Date.parse(dates[0]);t+29*day<=Date.parse(dates.at(-1));t+=day){
  windows++;
  if(![...starts].some(s=>s>=t&&s<t+30*day))empty++;
 }
 console.log(file,JSON.stringify({outcomes,windows,empty}));
}
// Independent cent-by-cent schedule oracle, same fixed assumptions as the product.
let checked=0,mismatch=0;
for(const reserve of [0,1,99999,100000,100001,300000,1200000,99999999])
for(const payroll of [1,99999,100000,250000])
for(const extra of [0,1,50000,100001])
for(const offset of [0,1,14,30,365])
for(const interval of [1,7,14,30,365]){
 const stress=Math.floor(reserve*.85);
 const plan=outlook({reserve:reserve/100,stressedReserve:stress/100},payroll/100,offset,interval,extra/100);
 for(const [key,balance] of [['base',reserve],['stress',stress]]){
  const count=Math.floor((balance-extra)/payroll);
  const due=count<0?0:offset+count*interval;
  const deficit=count<0?extra-balance:extra+(count+1)*payroll-balance;
  checked++;
  const expected=due>365?null:{day:due,gap:deficit/100};
  if(JSON.stringify(expected)!==JSON.stringify(plan[key]))mismatch++;
 }
}
console.log({checked,mismatch});
if(mismatch)process.exitCode=1;
