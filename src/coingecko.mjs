import {isAddress} from './solana.mjs';
const ROOT = 'https://pro-api.coingecko.com/api/v3/';
async function getPrices(ids, {key=process.env.COINGECKO_API_KEY, fetcher=fetch, now=Date.now(), maxAgeMs=300000}={}, mintMode=false) {
  if (!key || !key.trim()) throw new Error('CoinGecko key not configured');
  const unique = [...new Set(ids)];
  if (!unique.length || unique.length>100 || unique.some(id=>mintMode?!isAddress(id):typeof id!=='string'||!/^[a-z0-9-]+$/.test(id))) throw new Error('Invalid CoinGecko IDs');
  const url = new URL(mintMode?'simple/token_price/solana':'simple/price', ROOT);
  url.search = new URLSearchParams({[mintMode?'contract_addresses':'ids']:unique.join(','),vs_currencies:'usd',include_market_cap:'true',include_24hr_vol:'true',include_24hr_change:'true',include_last_updated_at:'true'});
  const response = await fetcher(url, {headers:{'x-cg-pro-api-key':key,accept:'application/json'},signal:AbortSignal.timeout(15000),redirect:'error'}).catch(()=>{throw new Error('CoinGecko connection failed');});
  if (!response.ok) throw new Error('CoinGecko HTTP '+response.status);
  const body = await response.json();
  if (!body || typeof body!=='object' || Array.isArray(body)) throw new Error('Malformed CoinGecko data');
  return unique.map(id=>{
    const p=body[id];
    const updatedAt=Number.isFinite(p?.last_updated_at)?p.last_updated_at*1000:null;
    const fresh=updatedAt!==null && updatedAt<=now+60000 && now-updatedAt<=maxAgeMs;
    const valid=Number.isFinite(p?.usd)&&p.usd>0;
    return {id,priceUsd:fresh&&valid?p.usd:null,updatedAt,status:!valid?'missing':!fresh?'stale':'fresh',marketCapUsd:fresh&&Number.isFinite(p?.usd_market_cap)?p.usd_market_cap:null,volume24hUsd:fresh&&Number.isFinite(p?.usd_24h_vol)?p.usd_24h_vol:null,change24hPct:fresh&&Number.isFinite(p?.usd_24h_change)?p.usd_24h_change:null,source:'CoinGecko'};
  });
}

export const getMarketData=(ids,options)=>getPrices(ids,options);
export const getTokenMarketData=(mints,options)=>getPrices(mints,options,true);
