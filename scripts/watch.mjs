import {readFile} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {explainScan} from '../src/agent.mjs';
import {monitorOnce} from '../src/monitor.mjs';
import {connectDatabase,databaseStore} from '../src/database.mjs';
import {localStore} from '../src/state.mjs';
import {isAddress} from '../src/solana.mjs';
const file=process.argv[2];
if(!file)throw new Error('Usage: node --env-file=.env scripts/watch.mjs policy.json [--once]');
const {wallet,policy,intervalSeconds=300}=JSON.parse(await readFile(file,'utf8'));
if(!isAddress(wallet)||!Number.isInteger(intervalSeconds)||intervalSeconds<60||intervalSeconds>86400)throw new Error('Invalid wallet or interval (60–86400 seconds)');
const store=process.env.DATABASE_URL?databaseStore(connectDatabase()):localStore('.local-state');
let stopping=false;
const stop=new AbortController();
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{stopping=true;stop.abort();});
do{
 try{
  const previous=await store.load(wallet);
  const next=await monitorOnce({wallet,policy,previous});
  next.brief=next.events.length?await explainScan(next):previous?.brief??null;
  next.history=[...(previous?.history??[]),...next.events].slice(-1000);
  await store.save(wallet,next,policy);
  console.log(JSON.stringify({at:next.at,activeAlerts:next.alerts.length,events:next.events,valuationIncomplete:next.report.incomplete}));
 }catch(e){console.error(new Date().toISOString(),'Scan unsuccessful; previous state retained.',e.message);if(process.argv.includes('--once'))process.exitCode=1;}
 if(process.argv.includes('--once')||stopping)break;
 try{await sleep(intervalSeconds*1000,undefined,{signal:stop.signal});}catch{break;}
}while(!stopping);
