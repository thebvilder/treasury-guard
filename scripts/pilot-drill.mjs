// Simulated boundary cases only. No participant or observed outcome claims.
import {assess,summarize} from '../src/pilot.mjs';
import assert from 'node:assert/strict';
const cases=[];
for(const bills of [1,3,12]){
 for(const delta of [-50000,-10001,-10000,-9999,-1,0,1,9999,10000,50000]){
  const schedule=Array.from({length:bills},(_,i)=>({date:'2027-01-'+String(i+1).padStart(2,'0'),usd:'100'}));
  const available=((bills*10000+110000+delta)/100).toFixed(2);
  const result=assess({available,payment:'1000',floor:'100',start:'2026-12-12',end:'2027-01-12',bills:schedule.reverse(),verified:true});
  assert.equal(result.balance,delta);
  const label=delta<0?'short':'covered';
  assert.equal(result.call,label);
  cases.push({label,guard:result.call,baseline:Number(available)>=1000?'covered':'short'});
 }
}
console.log('Synthetic only. Comparator checks payment alone.',summarize(cases));
