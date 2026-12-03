import test from 'node:test';
import assert from 'node:assert/strict';
import {authorized,validPolicyBody} from '../src/hosted-auth.mjs';
import {GET as demo} from '../app/api/demo/route.js';
import {POST as live} from '../app/api/scan/route.js';
import {POST as tick} from '../app/api/tick/route.js';
test('hosted API fails closed with absent or incorrect access secrets',async()=>{
 assert.equal(authorized('Bearer secret','secret'),false);
 assert.equal(authorized('Bearer '+'x'.repeat(32),'x'.repeat(32)),true);
 assert.equal(authorized('Bearer '+'y'.repeat(32),'x'.repeat(32)),false);
 assert.equal((await live(new Request('https://example.test/api/scan',{method:'POST'}))).status,401);
 assert.equal((await tick(new Request('https://example.test/api/tick',{method:'POST'}))).status,401);
 assert.equal(validPolicyBody({payrollUsd:-1}),false);
});
test('public scenario API is simulated and produces early warning',async()=>{
 const response=await demo(new Request('https://example.test/api/demo?step=1'));
 const r=await response.json();assert.equal(r.demo,true);assert.equal(r.brief.source,'deterministic rules');
 assert.equal(r.report.coverage,1.1);assert.ok(r.alerts.some(a=>a.code==='PROJECTED_PAYROLL_SHORTFALL'));
});
