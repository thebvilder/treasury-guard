export const USDC_MINT='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const PROGRAMS=['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];
export function isAddress(s) {
 if(typeof s!=='string'||!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false;
 const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
 let n=0n; for(const c of s)n=n*58n+BigInt(alphabet.indexOf(c));
 let bytes=0;while(n){bytes++;n>>=8n;} return bytes+(s.match(/^1*/)?.[0].length??0)===32;
}
export async function getWallet(wallet,{rpcUrl=process.env.SOLANA_RPC_URL||'https://api.mainnet-beta.solana.com',fetcher=fetch}={}) {
 if(!isAddress(wallet))throw new Error('Invalid Solana public address');
 if(new URL(rpcUrl).protocol!=='https:')throw new Error('RPC must use HTTPS');
 async function rpc(method,params,id){
  const res=await fetcher(rpcUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id,method,params}),signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!res.ok)throw new Error('Solana RPC HTTP '+res.status);
  const b=await res.json();
  if(!b||typeof b!=='object'||Array.isArray(b)||b.error||b.id!==id||!b.result||!Number.isSafeInteger(b.result.context?.slot))throw new Error('Solana RPC invalid result: '+method);
  return b.result;
 }
 const cfg={commitment:'confirmed'};
 const [balance,...tokens]=await Promise.all([rpc('getBalance',[wallet,cfg],1),...PROGRAMS.map((programId,i)=>rpc('getTokenAccountsByOwner',[wallet,{programId},{...cfg,encoding:'jsonParsed'}],i+2))]);
 if(!Number.isSafeInteger(balance.value)||balance.value<0)throw new Error('Invalid SOL balance');
 const grouped=new Map();
 for(const t of tokens){
  if(!Array.isArray(t.value))throw new Error('Invalid token response');
  for(const item of t.value){
   const info=item.account?.data?.parsed?.info;
   const a=info?.tokenAmount;
   if(info?.owner!==wallet||!isAddress(info?.mint)||!a||!/^[0-9]+$/.test(a.amount)||!Number.isInteger(a.decimals)||a.decimals<0||a.decimals>255)throw new Error('Invalid token account');
   const units=BigInt(a.amount);
   if(units===0n)continue;
   const old=grouped.get(info.mint)??{raw:0n,available:0n,decimals:a.decimals};
   if(old.decimals!==a.decimals)throw new Error('Inconsistent token decimals');
   old.raw+=units;
   if(info.state==='initialized')old.available+=units;
   grouped.set(info.mint,old);
  }
 }
 const holdings=[{id:'native-sol',symbol:'SOL',coinId:'solana',units:balance.value/1e9,availableUnits:balance.value/1e9,rawAmount:String(balance.value),decimals:9}];
 for(const [mint,a] of grouped){
  const unit=n=>Number(n)/10**a.decimals;
  holdings.push({id:mint,mint,symbol:mint===USDC_MINT?'USDC':null,coinId:mint===USDC_MINT?'usd-coin':null,units:unit(a.raw),availableUnits:unit(a.available),rawAmount:String(a.raw),decimals:a.decimals});
 }
 return {wallet,holdings,slots:[balance,...tokens].map(x=>x.context.slot),source:'Solana RPC',observedAt:new Date().toISOString()};
}
