import {createScheduler} from './scheduler.mjs';
import {scenarioStep} from './scenario.mjs';
import {connectDatabase,databaseStore} from './database.mjs';
import {localStore} from './state.mjs';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {monitorOnce} from './monitor.mjs';
import {explainScan} from './agent.mjs';
import {evaluate} from './risk.mjs';
import {isAddress,USDC_MINT} from './solana.mjs';
const assets=[{id:'native-sol',symbol:'SOL',units:100,priceUsd:150,shock:.25,payrollEligible:false},{id:USDC_MINT,symbol:'USDC',units:11000,priceUsd:1,shock:.15,payrollEligible:true}];
const defaultPolicy={payrollUsd:10000,maxConcentration:.6,minPayrollCoverage:1};
const files={'/':['index.html','text/html;charset=utf-8'],'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript']};
export function buildServer({monitor=monitorOnce,explain=explainScan,store=null,intervalMs=300000}={}){
 const scheduler=createScheduler({monitor,explain,store,intervalMs});
 let scenario=null;
 let busy=false;
 const server=createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'");
  const json=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
  try{
   if(req.method==='GET'&&Object.hasOwn(files,req.url)){const [file,type]=files[req.url];res.writeHead(200,{'Content-Type':type});res.end(await readFile(new URL('../web/'+file,import.meta.url)));return;}
   if(req.method==='GET'&&req.url==='/api/demo'){const report=evaluate(assets,defaultPolicy);return json(200,{demo:true,report,alerts:report.alerts});}
   if(req.method==='GET'&&req.url==='/api/monitor')return json(200,scheduler.state());
   if(req.method==='POST'&&req.url==='/api/monitor/stop'){if(req.headers.origin&&!/^http:\/\/127\.0\.0\.1:\d+$/.test(req.headers.origin))return json(403,{error:'Local requests only'});return json(200,scheduler.stop());}
   if(req.method==='POST'&&req.url==='/api/scenario'){if(req.headers.origin&&!/^http:\/\/127\.0\.0\.1:\d+$/.test(req.headers.origin))return json(403,{error:'Local requests only'});const step=scenario?Math.min(scenario.step+1,2):0;scenario=await scenarioStep(step,scenario);return json(200,{...scenario,brief:await explain(scenario)});}
   if(req.method==='POST'&&req.url==='/api/scenario/reset'){scenario=null;return json(200,{ok:true});}
   if(req.method==='POST'&&['/api/scan','/api/monitor/start'].includes(req.url)){
    if(req.headers.origin&&!/^http:\/\/127\.0\.0\.1:\d+$/.test(req.headers.origin))return json(403,{error:'Local requests only'});
    if(!req.headers['content-type']?.startsWith('application/json'))return json(415,{error:'JSON required'});
    if(busy||scheduler.state().running||scheduler.state().busy)return json(429,{error:'Scan already running'});
    busy=true;
    try{
     let data='';for await(const part of req){data+=part;if(data.length>4096)return json(413,{error:'Request too large'});}
     let body;try{body=JSON.parse(data);}catch{return json(400,{error:'Invalid JSON'});}
     if(!isAddress(body.wallet)||!Number.isFinite(body.payrollUsd)||body.payrollUsd<0||body.payrollUsd>1e9)return json(400,{error:'Enter a valid public Solana address and payroll amount.'});
     const policy={...defaultPolicy,payrollUsd:body.payrollUsd};
     if(req.url==='/api/monitor/start')return json(202,scheduler.start(body.wallet,policy));
     const result=await monitor({wallet:body.wallet,policy});
     return json(200,{...result,brief:await explain(result),demo:false});
    }finally{busy=false;}
   }
   return json(404,{error:'Not found'});
  }catch{return json(502,{error:'Unable to read live data. Please retry.'});}
 });
 server.on('close',()=>scheduler.stop());
 return server;
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1])buildServer({store:process.env.DATABASE_URL?databaseStore(connectDatabase()):localStore('.local-state')}).listen(8787,'127.0.0.1',()=>console.log('Treasury Guard: http://127.0.0.1:8787'));
