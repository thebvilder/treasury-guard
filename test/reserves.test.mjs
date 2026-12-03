import test from 'node:test';
import assert from 'node:assert/strict';
import {reservePlan,parseUsd} from '../src/reserves.mjs';
import {scenarioStep} from '../src/scenario.mjs';
test('reserve simulation blocks $1500 and permits review of $500 in healthy scenario',async()=>{
 const {report}=await scenarioStep(0);
 const blocked=reservePlan(report,'10000','1500');
 assert.equal(blocked.decision,'blocked');assert.equal(blocked.postGap,500);
 const pass=reservePlan(report,'10000','500');
 assert.equal(pass.decision,'review');assert.equal(pass.remaining,10500);assert.equal(pass.headroom,1000);
});
test('reserve minimum boundary is exact',()=>{assert.equal(reservePlan({reserve:11000},'10000','1000').decision,'review');assert.equal(reservePlan({reserve:11000},'10000','1000.01').decision,'blocked')});
test('underfunded reserves cannot approve expenses',async()=>{const {report}=await scenarioStep(2);const x=reservePlan(report,'10000','1');assert.equal(x.gap,870);assert.equal(x.decision,'blocked')});
test('unknown or stale reserve fails closed',()=>{assert.equal(reservePlan({reserve:11000,reserveIncomplete:true},'10000','500').decision,'unknown');assert.equal(reservePlan(null,'10000','500').decision,'unknown')});
test('rejects invalid amounts and spending above available funds',()=>{for(const x of ['-1','0','1.001','1e3','Infinity',''])assert.equal(parseUsd(x),null);assert.equal(reservePlan({reserve:10},'5','20').decision,'blocked')});
