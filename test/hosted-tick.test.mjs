import test from 'node:test';
import assert from 'node:assert/strict';
import {hostedTick} from '../src/hosted-monitor.mjs';
import {monitorOnce} from '../src/monitor.mjs';
import {evaluate} from '../src/risk.mjs';
import {demoAssets,demoPolicy} from '../src/demo-data.mjs';

test('hosted tick returns zero if no wallet is due; no scan or persistence',async()=>{
 const result=await hostedTick({sql:{query:async()=>[]},storeFactory:()=>assert.fail('store must not open'),monitor:()=>assert.fail('must not scan')});
 assert.deepEqual(result,{processed:0});
});

test('hosted tick processes a due synthetic wallet and persists alert transitions without duplication',async()=>{
 const wallet='11111111111111111111111111111111';
 let state=null,step=1,explanations=0,history=[];
 const sql={query:async()=>[{address:wallet,policy:demoPolicy}]};
 const store={load:async()=>state,save:async(w,scan,policy)=>{
  assert.equal(w,wallet);assert.deepEqual(policy,demoPolicy);
  history.push(...scan.events);state=structuredClone(scan);
 }};
 const options={sql,storeFactory:()=>store,
  monitor:args=>monitorOnce({...args,scanner:async()=>evaluate(demoAssets(step),demoPolicy),liquidity:async()=>({results:[],alerts:[]})}),
  explain:async()=>({source:'synthetic test',id:++explanations})};
 assert.deepEqual(await hostedTick(options),{processed:1,events:1});
 assert.equal(history[0].alert.code,'PROJECTED_PAYROLL_SHORTFALL');
 assert.deepEqual(await hostedTick(options),{processed:1,events:0});
 assert.equal(explanations,1);
 step=2;
 const result=await hostedTick(options);assert.equal(result.processed,1);
 assert.ok(result.events>=1);
 assert.ok(state.alerts.some(a=>a.code==='PAYROLL_COVERAGE'));
 assert.ok(history.some(e=>e.alert.code==='PAYROLL_COVERAGE'&&e.type==='opened'));
});
