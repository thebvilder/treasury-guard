import test from 'node:test';
import assert from 'node:assert/strict';
import {instantDemo} from '../src/demo-data.mjs';
import {scenarioStep} from '../src/scenario.mjs';
test('instant public demo matches existing engine, all stages and alert transitions',async()=>{
 let prev=null;
 for(let step=0;step<3;step++){
  prev=await scenarioStep(step,prev);const d=instantDemo(step);
  assert.deepEqual(d.report,prev.report);assert.deepEqual(d.alerts,prev.alerts);
  assert.deepEqual(d.history.map(x=>[x.type,x.key]),prev.history.map(x=>[x.type,x.key]));
 }
});
