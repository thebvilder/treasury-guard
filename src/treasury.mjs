import {getWallet,USDC_MINT} from './solana.mjs';
import {getMarketData,getTokenMarketData} from './coingecko.mjs';
import {evaluate} from './risk.mjs';
export async function scanTreasury(wallet,policy,{walletReader=getWallet,coinReader=getMarketData,tokenReader=getTokenMarketData}={}){
 const snapshot=await walletReader(wallet);
 const ids=[...new Set(snapshot.holdings.map(h=>h.coinId).filter(Boolean))];
 const mints=snapshot.holdings.filter(h=>!h.coinId&&h.mint).map(h=>h.mint);
 const quotes=ids.length?await coinReader(ids):[];
 // Bound API usage; unqueried assets stay explicitly unknown.
 for(let i=0;i<Math.min(mints.length,300);i+=100) quotes.push(...await tokenReader(mints.slice(i,i+100)));
 const byId=new Map(quotes.map(q=>[q.id,q]));
 const eligible=policy.payrollEligibleIds??[USDC_MINT];
 const positions=snapshot.holdings.map(h=>{
  const q=byId.get(h.coinId??h.mint);
  const priceUsd=q?.status==='fresh'?q.priceUsd:null;
  return {...h,priceUsd,priceStatus:q?.status??'unpriced',priceUpdatedAt:q?.updatedAt??null,
    payrollEligible:eligible.includes(h.id),
    shock:policy.shocks?.[h.id]??(h.id===USDC_MINT?0.15:0.25),
    volume24hUsd:q?.volume24hUsd??null,change24hPct:q?.change24hPct??null};
 });
 const result=evaluate(positions,policy);
 return {...result,wallet:snapshot.wallet,observedAt:snapshot.observedAt,slots:snapshot.slots,sources:['Solana RPC','CoinGecko'],scenarioType:'hypothetical',liquidityNote:'Trading volume is contextual, not guaranteed exit liquidity.'};
}
