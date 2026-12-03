import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluate} from '../src/risk.mjs';
const policy={payrollUsd:10000,maxConcentration:0.6,minPayrollCoverage:1};
const assets=[{id:'usdc',units:11000,priceUsd:1,shock:.15,payrollEligible:true},{id:'sol',units:100,priceUsd:150,shock:.25,payrollEligible:false}];
test('signals stress breach before current reserve breach',()=>{
 const r=evaluate(assets,policy);
 assert.equal(r.total,26000); assert.equal(r.coverage,1.1);
 assert.equal(r.stressedCoverage,.935); assert.equal(r.scenarioLoss,5400);
 assert.ok(r.alerts.some(a=>a.code==='PROJECTED_PAYROLL_SHORTFALL'));
});
test('incomplete pricing never claims full concentration',()=>{
 const r=evaluate([...assets,{id:'unknown',units:1,priceUsd:null,shock:1}],policy);
 assert.equal(r.incomplete,true); assert.equal(r.positions[0].weight,null);
});
test('zero obligations avoid infinite coverage',()=>assert.equal(evaluate([], {...policy,payrollUsd:0}).coverage,null));
test('reject invalid and duplicated data',()=>{
 assert.throws(()=>evaluate([{...assets[0],priceUsd:-1}],policy));
 assert.throws(()=>evaluate([assets[0],assets[0]],policy));
});
test('current critical breach takes priority',()=>{
 const r=evaluate(assets,{...policy,payrollUsd:20000});
 assert.ok(r.alerts.some(a=>a.code==='PAYROLL_COVERAGE'));
 assert.ok(!r.alerts.some(a=>a.code==='PROJECTED_PAYROLL_SHORTFALL'));
});
