import {monitorOnce} from './monitor.mjs';
import {explainScan} from './agent.mjs';
export function createScheduler({monitor=monitorOnce,explain=explainScan,store=null,intervalMs=300000}={}){
 let config=null,timer=null,busy=false,last=null,error=null,generation=0;
 const state=()=>({running:config!==null,busy,last,error,intervalMs,nextScanAt:config?.nextScanAt??null});
 async function tick(g){
  if(!config||g!==generation||busy)return;
  const current=config;busy=true;error=null;
  try{
   const previous=last??await store?.load(current.wallet)??null;
   const scan=await monitor({wallet:current.wallet,policy:current.policy,previous});
   if(g!==generation)return;
   scan.history=[...(previous?.history??[]),...scan.events??[]].slice(-1000);
   scan.brief=scan.events?.length||!previous?.brief?await explain(scan):previous.brief;
   if(g!==generation)return;
   await store?.save(current.wallet,scan,current.policy);
   if(g===generation)last=scan;
  }catch{if(g===generation)error='Scan unavailable; last successful observations retained.';}
  finally{
   busy=false;
   if(config&&g===generation){config.nextScanAt=new Date(Date.now()+intervalMs).toISOString();timer=setTimeout(()=>tick(g),intervalMs);timer.unref?.();}
  }
 }
 function start(wallet,policy){
  if(config||busy)throw Error('A monitor is already active or stopping');
  generation++;config={wallet,policy,nextScanAt:new Date().toISOString()};last=null;error=null;
  void tick(generation);return state();
 }
 function stop(){generation++;config=null;clearTimeout(timer);timer=null;return state();}
 return {start,stop,state};
}
