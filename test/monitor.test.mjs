import test from 'node:test';
import assert from 'node:assert/strict';
import {monitorOnce} from '../src/monitor.mjs';
import {assessLiquidity,getPoolDepth} from '../src/liquidity.mjs';
import {USDC_MINT} from '../src/solana.mjs';
const alert={code:'CONCENTRATION',severity:'warning',asset:'SOL'};
const base={positions:[],alerts:[alert],incomplete:false};
const liquidity=async()=>({results:[],alerts:[]});
const run=(report,previous)=>monitorOnce({wallet:'demo',policy:{},scanner:async()=>report,liquidity,previous});
test('opens alert once, deduplicates subsequent scans and resolves only after observation',async()=>{
 const first=await run(base);assert.equal(first.events[0].type,'opened');
 const second=await run(base,first);assert.equal(second.events.length,0);
 const third=await run({...base,alerts:[],incomplete:true},second);assert.equal(third.events.length,0);assert.equal(third.alerts.length,1);
 const fourth=await run({...base,alerts:[]},third);assert.equal(fourth.events[0].type,'resolved');
});
test('screens pool reserve without claiming executable liquidity',async()=>{
 const result=await assessLiquidity([{id:USDC_MINT,mint:USDC_MINT,value:10000,units:10000}],{reader:async()=>({largestPoolReserveUsd:100000,source:'CoinGecko Onchain'})});
 assert.equal(result.results[0].status,'elevated');assert.equal(result.alerts[0].ratio,.1);
});
test('unknown pool data never signals safety',async()=>{
 const result=await assessLiquidity([{id:USDC_MINT,mint:USDC_MINT,value:10000,units:10000}],{reader:async()=>{throw Error('unavailable')}});
 assert.equal(result.results[0].status,'unknown');
});
test('pool response deduplicates and distinguishes null reserve',async()=>{
 const pool=await getPoolDepth(USDC_MINT,{key:'mock',fetcher:async()=>({ok:true,json:async()=>({data:[{attributes:{address:'a',reserve_in_usd:'5000'}},{attributes:{address:'a',reserve_in_usd:'5000'}},{attributes:{address:'b',reserve_in_usd:null}}]})})});
 assert.equal(pool.pools.length,1);assert.equal(pool.largestPoolReserveUsd,5000);
});
import {localStore} from '../src/state.mjs';
import {mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('local persistence round trips state without exposing file permissions',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tg-test-'));
 try{
 const wallet='11111111111111111111111111111111';
 const store=localStore(dir);assert.equal(await store.load(wallet),null);
 await store.save(wallet,{alerts:[alert]});
 assert.deepEqual(await store.load(wallet),{alerts:[alert]});
 assert.equal((await stat(join(dir,wallet+'.json'))).mode&0o777,0o600);
 await assert.rejects(store.load('../outside'),/Invalid wallet/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
