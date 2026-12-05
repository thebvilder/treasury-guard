import {isAddress} from './solana.mjs';
export const WRAPPED_SOL='So11111111111111111111111111111111111111112';
function positive(x){if(typeof x!=='number'&&(typeof x!=='string'||x.trim()===''))return null;const n=Number(x);return Number.isFinite(n)&&n>=0?n:null;}
export async function getPoolDepth(mint,{key=process.env.COINGECKO_API_KEY,fetcher=fetch}={}){
 if(!isAddress(mint))throw new Error('Invalid token mint');
 if(!key)throw new Error('CoinGecko key not configured');
 const url=new URL('https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/'+mint+'/pools');
 const res=await fetcher(url,{headers:{'x-cg-pro-api-key':key,accept:'application/json'},signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!res.ok)throw new Error('CoinGecko pool HTTP '+res.status);
 const body=await res.json();
 if(!Array.isArray(body?.data))throw new Error('Malformed pool response');
 const pools=new Map();
 for(const row of body.data){
  const a=row.attributes; const reserve=positive(a?.reserve_in_usd);
  if(!a?.address||reserve===null||pools.has(a.address))continue;
  pools.set(a.address,{address:a.address,reserveUsd:reserve,volume24hUsd:positive(a.volume_usd?.h24)});
 }
 return {mint,pools:[...pools.values()],largestPoolReserveUsd:pools.size?Math.max(...[...pools.values()].map(p=>p.reserveUsd)):null,source:'CoinGecko Onchain',observedAt:new Date().toISOString()};
}
export async function assessLiquidity(positions,{reader=getPoolDepth,limit=5,threshold=.05}={}){
 const results=[];
 const selected=positions.filter(p=>p.value>0&&(p.mint||p.id==='native-sol')).sort((a,b)=>b.value-a.value).slice(0,limit);
 for(const p of selected){
  try{
   const depth=await reader(p.mint??WRAPPED_SOL);
   const reserve=depth.largestPoolReserveUsd;
   const ratio=reserve>0?p.value/reserve:null;
   results.push({asset:p.id,positionUsd:p.value,largestPoolReserveUsd:reserve,positionToPoolRatio:ratio,status:ratio===null?'unknown':ratio>=threshold?'elevated':'observed',source:depth.source,observedAt:depth.observedAt});
  }catch{results.push({asset:p.id,positionUsd:p.value,status:'unknown',reason:'Pool data unavailable'});}
 }
 return {results,alerts:results.filter(r=>r.status==='elevated').map(r=>({code:'POOL_DEPTH_EXPOSURE',severity:'warning',asset:r.asset,ratio:r.positionToPoolRatio})),unassessedCount:positions.filter(p=>p.units>0).length-selected.length,note:'Pool reserve is a screening proxy, not an executable quote or slippage estimate.'};
}
