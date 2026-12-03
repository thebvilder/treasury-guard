import {getWallet} from '../src/solana.mjs';
import {getMarketData} from '../src/coingecko.mjs';
try {
 const snapshot=await getWallet(process.argv[2]);
 const prices=await getMarketData(snapshot.holdings.map(x=>x.coinId).filter(Boolean));
 console.table(snapshot.holdings.slice(0,20).map(h=>({asset:h.symbol||h.mint,units:h.units,priceUsd:prices.find(p=>p.id===h.coinId)?.priceUsd??null})));
 console.log('Total assets:',snapshot.holdings.length,'(first 20 shown)');
 console.log('On-chain source:',snapshot.source,'Market source: CoinGecko');
} catch(e){console.error(e.message);process.exitCode=1;}
