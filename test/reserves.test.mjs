import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDecisionPacket,reservePlan,parseUsd} from '../src/reserves.mjs';
import {scenarioStep} from '../src/scenario.mjs';
import {instantDemo} from '../src/demo-data.mjs';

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

test('decision packet produces auditable provenance, risk drivers, next steps, and human approval boundary',()=>{
 const healthy=instantDemo(0);
 const blockedPacket=buildDecisionPacket(healthy,'10000','1500');
 assert.equal(blockedPacket.mode,'simulation');
 assert.equal(blockedPacket.provenance.observedAt,null);
 assert.equal(blockedPacket.treasurySnapshot.eligibleReserveUsd,11000);
 assert.equal(blockedPacket.treasurySnapshot.payrollCoveragePct,110);
 assert.equal(blockedPacket.proposedExpense.decision,'blocked');
 assert.equal(blockedPacket.proposedExpense.outcomeLabel,'POLICY WOULD BLOCK');
 assert.equal(blockedPacket.proposedExpense.postExpenseCoveragePct,95);
 assert.ok(blockedPacket.riskDrivers.some(d=>d.code==='PROPOSED_EXPENSE_BREACH'));
 assert.equal(blockedPacket.humanApprovalBoundary.humanApprovalRequired,true);
 assert.equal(blockedPacket.humanApprovalBoundary.executionCapability,'none');

 const allowedPacket=buildDecisionPacket(healthy,'10000','500');
 assert.equal(allowedPacket.proposedExpense.decision,'review');
 assert.equal(allowedPacket.proposedExpense.postExpenseCoveragePct,105);
 assert.equal(allowedPacket.riskDrivers.length,0);
 assert.ok(allowedPacket.recommendedNextSteps.length>=2);

 const warning=instantDemo(1);
 const warningPacket=buildDecisionPacket(warning,'10000','500');
 assert.ok(warningPacket.riskDrivers.some(d=>d.code==='PROJECTED_PAYROLL_SHORTFALL'&&d.actionRecommendation.length>10));
});

test('decision packet fails closed and preserves unknown values when live prices are missing',()=>{
 const liveUnpriced={
  demo:false,
  at:'2026-12-05T15:00:00Z',
  report:{
   sources:['Solana RPC','CoinGecko'],
   reserve:0,
   stressedReserve:0,
   coverage:null,
   stressedCoverage:null,
   incomplete:true,
   reserveIncomplete:true,
   positions:[{id:'usdc',symbol:'USDC',units:10000,availableUnits:10000,priceUsd:null,priceStatus:'unpriced',payrollEligible:true,shock:0.15}],
   alerts:[{code:'RESERVE_UNPRICED',severity:'warning'}]
  },
  alerts:[{code:'RESERVE_UNPRICED',severity:'warning'}],
  liquidity:{note:'Observed pool reserves are a screening proxy, not an executable quote.'}
 };
 const packet=buildDecisionPacket(liveUnpriced,'10000','500');
 assert.equal(packet.mode,'live');
 assert.equal(packet.provenance.observedAt,'2026-12-05T15:00:00Z');
 assert.deepEqual(packet.provenance.sources,['Solana RPC','CoinGecko']);
 assert.equal(packet.treasurySnapshot.eligibleReserveUsd,null);
 assert.equal(packet.treasurySnapshot.payrollCoveragePct,null);
 assert.equal(packet.proposedExpense.decision,'unknown');
 assert.ok(packet.assumptions.pricing.includes('never valued at $0'));
 assert.ok(packet.riskDrivers.some(d=>d.code==='UNVERIFIED_RESERVE_FAIL_CLOSED'));
 assert.ok(packet.riskDrivers.some(d=>d.code==='RESERVE_UNPRICED'));
});
