import test from 'node:test';
import assert from 'node:assert/strict';
import {scanTreasury} from '../src/treasury.mjs';
import {USDC_MINT} from '../src/solana.mjs';
import {getTokenMarketData} from '../src/coingecko.mjs';
const policy={payrollUsd:10000,maxConcentration:.6,minPayrollCoverage:1};
const snapshot={wallet:'example',holdings:[{id:'native-sol',coinId:'solana',units:100,availableUnits:100},{id:USDC_MINT,coinId:'usd-coin',units:15000,availableUnits:11000}]};
const walletReader=async()=>snapshot;
const coinReader=async()=>[{id:'solana',status:'fresh',priceUsd:150},{id:'usd-coin',status:'fresh',priceUsd:1}];
test('combines market and wallet data; excludes frozen tokens from reserves',async()=>{
 const r=await scanTreasury('example',policy,{walletReader,coinReader});
 assert.equal(r.total,30000);assert.equal(r.reserve,11000);assert.equal(r.coverage,1.1);
 assert.ok(r.alerts.some(a=>a.code==='PROJECTED_PAYROLL_SHORTFALL'));
});
test('stale eligible reserve prevents false certainty',async()=>{
 const r=await scanTreasury('example',policy,{walletReader,coinReader:async()=>[{id:'usd-coin',status:'stale',priceUsd:null}]});
 assert.equal(r.coverage,null);assert.equal(r.incomplete,true);assert.equal(r.reserveIncomplete,true);
 assert.ok(r.alerts.some(a=>a.code==='RESERVE_UNPRICED'));
});
test('contract price requests preserve case-sensitive Solana mint',async()=>{
 const now=1700000000000;
 const [r]=await getTokenMarketData([USDC_MINT],{key:'mock',now,fetcher:async(url)=>{
 assert.equal(url.pathname,'/api/v3/simple/token_price/solana');
 assert.equal(url.searchParams.get('contract_addresses'),USDC_MINT);
 return {ok:true,json:async()=>({[USDC_MINT]:{usd:1,last_updated_at:now/1000}})};
 }});
 assert.equal(r.priceUsd,1);
});
