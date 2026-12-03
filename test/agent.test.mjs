import test from 'node:test';
import assert from 'node:assert/strict';
import {explainScan} from '../src/agent.mjs';
const scan={wallet:'PRIVATE-WALLET',alerts:[{code:'PAYROLL_COVERAGE',severity:'critical',coverage:.8},{code:'CONCENTRATION',severity:'warning',asset:'PRIVATE-ASSET'}]};
test('agent uses only bounded alert evidence and cannot suppress critical risk',async()=>{
 const r=await explainScan(scan,{key:'secret',fetcher:async(url,opts)=>{
 const body=JSON.parse(opts.body);assert.equal(body.store,false);assert.ok(!body.input.includes('PRIVATE'));assert.equal(body.tools,undefined);
 return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:JSON.stringify({priorityIndexes:[1],summary:'Review current policy findings.'})}]}]})};
 }});
 assert.equal(r.source,'OpenAI model');assert.equal(r.priorities[0].severity,'critical');
});
test('agent fails closed to deterministic explanation',async()=>{
 const r=await explainScan(scan,{key:'secret',fetcher:async()=>({ok:true,json:async()=>({output:[{content:[{type:'output_text',text:'{"priorityIndexes":[99],"summary":"invalid"}'}]}]})})});
 assert.equal(r.source,'deterministic rules');assert.ok(r.note);
});
test('Groq strict schema adapter uses same evidence and preserves critical alerts',async()=>{
 const r=await explainScan(scan,{provider:'groq',key:'mock-groq',fetcher:async(url,opts)=>{
 assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
 const body=JSON.parse(opts.body);assert.equal(body.response_format.json_schema.strict,true);
 assert.ok(!JSON.stringify(body.messages).includes('PRIVATE'));
 return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({priorityIndexes:[1],summary:'Review existing findings.'})}}]})};
 }});
 assert.equal(r.source,'Groq model');assert.equal(r.priorities[0].severity,'critical');
});
test('model prose cannot turn a hypothetical shortfall into a real event',async()=>{
 const r=await explainScan({alerts:[{code:'PROJECTED_PAYROLL_SHORTFALL',severity:'warning',coverage:.935}]},{provider:'groq',key:'mock',fetcher:async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({priorityIndexes:[0],summary:'Your payroll has failed.'})}}]})})});
 assert.match(r.summary,/hypothetical shock/);
 assert.doesNotMatch(r.summary,/has failed/);
});
