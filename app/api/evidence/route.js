import history from '../../../research/native.json';
import {reconcile} from '../../../src/evidence.mjs';
export const dynamic='force-dynamic';
export async function GET(){
 try{
  const response=await fetch('https://api.mainnet-beta.solana.com',{
   method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',cache:'no-store',
   signal:AbortSignal.timeout(10000),
   body:JSON.stringify({id:1,jsonrpc:'2.0',method:'getMultipleAccounts',params:[
    history.map(r=>r.wallet),{commitment:'finalized',encoding:'base64',dataSlice:{offset:0,length:0}}]})
  });
  if(!response.ok)throw Error();
  const {slot,changed}=reconcile(history,(await response.json()).result);
  return Response.json({slot,changed,count:history.length,at:new Date().toISOString()},{headers:{'Cache-Control':'public, s-maxage=300'}});
 }catch{return Response.json({error:'Batch unavailable'},{status:503});}
}
