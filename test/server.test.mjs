import test from 'node:test';
import assert from 'node:assert/strict';
import {buildServer} from '../src/server.mjs';
test('demo and scan endpoints distinguish mock from live, reject invalid input',async()=>{
 const mock=async({wallet,policy})=>({wallet,report:{total:123},alerts:[],policy});
 const server=buildServer({monitor:mock});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 try{
 const base='http://127.0.0.1:'+server.address().port;
 const page=await fetch(base);assert.match(await page.text(),/Treasury Guard/);
 const demo=await(await fetch(base+'/api/demo')).json();assert.equal(demo.demo,true);assert.equal(demo.report.total,26000);
 const post=body=>fetch(base+'/api/scan',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await post({wallet:'bad',payrollUsd:100})).status,400);
 const live=await(await post({wallet:'11111111111111111111111111111111',payrollUsd:100})).json();
 assert.equal(live.demo,false);assert.equal(live.policy.payrollUsd,100);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
