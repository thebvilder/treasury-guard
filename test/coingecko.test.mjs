import test from 'node:test';
import assert from 'node:assert/strict';
import {getMarketData} from '../src/coingecko.mjs';
const now=1700000000000;
test('fetches prices with header authentication and timestamps',async()=>{
 const result=await getMarketData(['solana','usd-coin','solana'],{key:'test-key',now,fetcher:async(url,opts)=>{
  assert.equal(url.hostname,'pro-api.coingecko.com');
  assert.equal(opts.headers['x-cg-pro-api-key'],'test-key');
  assert.equal(url.searchParams.get('ids'),'solana,usd-coin');
  assert.ok(!url.toString().includes('test-key'));
  return {ok:true,json:async()=>({solana:{usd:150,last_updated_at:now/1000,usd_24h_vol:2000},'usd-coin':{usd:1,last_updated_at:now/1000-600}})};
 }});
 assert.equal(result[0].priceUsd,150);
 assert.equal(result[1].priceUsd,null);
 assert.equal(result[1].status,'stale');
});
test('unknown asset is not valued at zero',async()=>{
 const [result]=await getMarketData(['unknown'],{key:'test',now,fetcher:async()=>({ok:true,json:async()=>({})})});
 assert.equal(result.priceUsd,null);
 assert.equal(result.status,'missing');
});
test('fails without key and safely reports HTTP error',async()=>{
 await assert.rejects(getMarketData(['solana'],{key:''}),/not configured/);
 await assert.rejects(getMarketData(['solana'],{key:'secret',fetcher:async()=>({ok:false,status:401})}),/^Error: CoinGecko HTTP 401$/);
});
