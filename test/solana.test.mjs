import test from 'node:test';
import assert from 'node:assert/strict';
import {getWallet,isAddress,USDC_MINT} from '../src/solana.mjs';
const wallet='11111111111111111111111111111111';
const unknown='So11111111111111111111111111111111111111112';
const token=(mint,amount,state='initialized')=>({account:{data:{parsed:{info:{owner:wallet,mint,state,tokenAmount:{amount,decimals:6}}}}}});
test('reads SOL and both token programs, combines accounts, keeps frozen separate',async()=>{
 const calls=[];
 const fetcher=async(_,options)=>{
  const b=JSON.parse(options.body);calls.push(b.method);
  const value=b.id===1?2000000000:b.id===2?[token(USDC_MINT,'1000000'),token(USDC_MINT,'2000000','frozen')]:[token(unknown,'500000')];
  return {ok:true,json:async()=>({id:b.id,result:{context:{slot:10},value}})};
 };
 const s=await getWallet(wallet,{fetcher});
 assert.deepEqual(calls,['getBalance','getTokenAccountsByOwner','getTokenAccountsByOwner']);
 assert.equal(s.holdings[0].units,2);
 assert.equal(s.holdings[1].units,3);assert.equal(s.holdings[1].availableUnits,1);
 assert.equal(s.holdings[2].coinId,null);
});
test('validates base58 length before network',async()=>{
 assert.equal(isAddress(wallet),true);
 await assert.rejects(getWallet('invalid'),/Invalid Solana/);
});
test('RPC failure is not an empty wallet',async()=>await assert.rejects(getWallet(wallet,{fetcher:async()=>({ok:false,status:429})}),/429/));
