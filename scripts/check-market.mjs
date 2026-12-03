import {getMarketData} from '../src/coingecko.mjs';
try {
 const rows=await getMarketData(['solana','usd-coin']);
 console.table(rows.map(({id,priceUsd,status,source})=>({id,priceUsd,status,source})));
 if(rows.some(x=>x.status!=='fresh')) process.exitCode=1;
} catch(e) {console.error(e.message);process.exitCode=1;}
