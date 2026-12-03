import test from 'node:test';
import assert from 'node:assert/strict';
import {createScheduler} from '../src/scheduler.mjs';
import {scenarioStep} from '../src/scenario.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('simulated story detects emerging risk before actual simulated breach',async()=>{
 const a=await scenarioStep(0);assert.equal(a.alerts.length,0);
 const b=await scenarioStep(1,a);assert.equal(b.report.coverage,1.1);assert.equal(b.events[0].alert.code,'PROJECTED_PAYROLL_SHORTFALL');
 const c=await scenarioStep(2,b);assert.ok(c.events.some(e=>e.type==='opened'&&e.alert.code==='PAYROLL_COVERAGE'));assert.ok(c.events.some(e=>e.type==='resolved'&&e.alert.code==='PROJECTED_PAYROLL_SHORTFALL'));
});
test('scheduler runs autonomously and stops new scans',async()=>{
 let calls=0;const s=createScheduler({intervalMs:10,monitor:async()=>({alerts:[],events:[],report:{}}),explain:async()=>{calls++;return {summary:'ok'};}});
 try{s.start('wallet',{});await sleep(50);assert.equal(s.state().running,true);assert.ok(s.state().last);assert.equal(calls,1);s.stop();await sleep(20);assert.equal(s.state().running,false);}finally{s.stop();}
});
