import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assess,summarize} from '../src/pilot.mjs';
const base={available:'1000',payment:'400',floor:'100',start:'2026-12-12',end:'2027-01-12',verified:true,bills:[{date:'2027-01-01',usd:'300'},{date:'2026-12-13',usd:'200'}]};
test('exact cover and one cent short, chronological bills',()=>{
 assert.deepEqual(assess(base),{before:40000,limit:40000,call:'covered',balance:0,first:null});
 assert.equal(assess({...base,payment:'400.01'}).first,'2027-01-01');
 assert.equal(assess({...base,payment:'700.01'}).first,'2026-12-13');
 assert.equal(assess({...base,payment:'901'}).first,base.start);
});
test('missing, invalid, unverified or out-of-period inputs',()=>{
 for(const fields of [{verified:false},{floor:''},{payment:'0.001'},{payment:'-2'},{start:'2026-02-30'},{end:'2026-12-31'},{bills:[]}])assert.throws(()=>assess({...base,...fields}));
});
test('unknown labels cannot improve results',()=>{
 const s=summarize([{label:'short',baseline:'short',guard:'covered'},{label:'unknown',baseline:'short',guard:'short'}]);
 assert.equal(s.scored,1);assert.equal(s.worse,1);assert.equal(s.falseClear,1);
});
