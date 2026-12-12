import test from 'node:test';
import assert from 'node:assert/strict';
import {monitorOnce} from '../src/monitor.mjs';
import {outlook} from '../src/intelligence.mjs';
const report={reserve:200,stressedReserve:150};
test('first unmet payment under each scenario',()=>{
 const p=outlook(report,100,14,30,0);
 assert.deepEqual(p.base,{day:74,gap:100});
 assert.deepEqual(p.stress,{day:44,gap:50});
 assert.deepEqual(outlook(report,100,14,30,201).base,{day:0,gap:1});
 assert.equal(outlook(report,100,14,0,0),null);
 assert.equal(outlook({...report,reserveIncomplete:true},100,14,30,0),null);
 assert.equal(outlook(report,1,14,30,0).base,null);
});
const scan=(previous,i,units,wallet='one')=>monitorOnce({previous,wallet,scanner:async()=>({positions:[{id:'native-sol',units}],alerts:[],observedAt:new Date(i*300000).toISOString()}),liquidity:async()=>({alerts:[]})});
test('learn before alerting, deduplicate, resolve and reset on gaps or wallet switch',async()=>{
 let s;
 for(let i=0;i<=12;i++)s=await scan(s,i,10);
 assert.equal(s.report.behaviour.median,null);
 assert.equal((await scan(s,13,2,'two')).alerts.length,0);
 assert.equal((await scan(s,20,2)).alerts.length,0);
 s=await scan(s,13,5);
 assert.equal(s.events[0].alert.code,'UNUSUAL_SOL_DROP');
 s=await scan(s,14,2);
 assert.equal(s.events.length,0);
 s=await scan(s,15,2);
 assert.equal(s.events[0].type,'resolved');
});
