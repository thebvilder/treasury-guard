import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {benchmark,reconcile} from '../src/evidence.mjs';
const fixture=name=>JSON.parse(readFileSync(new URL('../research/'+name+'.json',import.meta.url)));
const run=values=>benchmark(Object.fromEntries(values.map((v,i)=>['2024-01-'+String(i+1).padStart(2,'0'),[v]])),0);
test('direct jumps miss, gaps interrupt, seventh day included, eighth excluded',()=>{
 assert.equal(run([1,.95]).events[0].lead,null);
 assert.equal(run([1,.99,null,.95]).signals[0].outcome,'unknown');
 assert.equal(run([1,.99,...Array(6).fill(1),.97]).events[0].lead,7);
 assert.equal(run([1,.99,...Array(7).fill(1),.97]).events[0].lead,null);
});
test('reproduce historical crossings and alerts',()=>{
 const {keys,data}=fixture('marks');
 const rows=keys.map((_,i)=>benchmark(data,i));
 const events=rows.flatMap(r=>r.events);
 assert.equal(events.length,19);
 assert.equal(events.filter(e=>e.lead).length,4);
 assert.equal(rows.flatMap(r=>r.signals).length,65);
});
test('archived comparison and invalid batches',()=>{
 const rows=fixture('native'),check=fixture('checkpoint');
 const batch={context:{slot:check.slot},value:check.balances.map(lamports=>({lamports,owner:'1'.repeat(32)}))};
 assert.deepEqual(reconcile(rows,batch),check);
 batch.value[0].lamports++;
 assert.equal(reconcile(rows,batch).changed,1);
 batch.value.pop();assert.throws(()=>reconcile(rows,batch));
});
