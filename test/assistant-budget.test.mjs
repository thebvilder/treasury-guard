import test from 'node:test';
import assert from 'node:assert/strict';
import {claimDemoBudget} from '../src/assistant-budget.mjs';
test('quota rejects disabled or excessive cap without database calls',async()=>{assert.equal(await claimDemoBudget(null,0),false);assert.equal(await claimDemoBudget(null,41),false)});
test('quota uses atomic capped update and rejects exhausted count',async()=>{
 const calls=[];const sql={query:async(q,args)=>{calls.push([q,args]);return q.includes('RETURNING')?[]:null}};
 assert.equal(await claimDemoBudget(sql,20),false);assert.match(calls[1][0],/requests < \$1 RETURNING/);assert.deepEqual(calls[1][1],[20]);
});
