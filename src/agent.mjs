const actionCatalog={
 UNUSUAL_SOL_DROP:'Reconcile the SOL change against approved transfers and fees.' ,
 CONCENTRATION:'Review concentration limits and exposure with the treasury owner.',
 PAYROLL_COVERAGE:'Verify the payroll obligation and available reserves with the finance team.',
 PROJECTED_PAYROLL_SHORTFALL:'Review the hypothetical stress scenario and contingency plan before payroll.',
 UNPRICED_ASSET:'Verify prices for unpriced assets before relying on total valuation.',
 RESERVE_UNPRICED:'Confirm current prices before treating payroll coverage as known.',
 POOL_DEPTH_EXPOSURE:'Request an executable liquidity assessment before relying on pool reserves.'
};
const descriptions={
 UNUSUAL_SOL_DROP:'Native SOL fell by at least 25% and 1 SOL, exceeding three times the median absolute change between prior scans.',
 CONCENTRATION:'Asset weight exceeds the configured concentration threshold.',
 PAYROLL_COVERAGE:'Current priced eligible reserves fall below the configured payroll coverage target.',
 PROJECTED_PAYROLL_SHORTFALL:'Current coverage meets policy, but a hypothetical shock would reduce eligible reserves below the coverage target. This is not a forecast or an actual shortfall.',
 UNPRICED_ASSET:'Some holdings have unknown or stale prices, so total valuation is partial.',
 RESERVE_UNPRICED:'Some eligible reserves cannot be priced, so payroll coverage cannot be verified.',
 POOL_DEPTH_EXPOSURE:'A position is large relative to observed pool reserves; this is not an executable liquidity quote.'
};
function briefFor(alerts,source){
 const priorities=alerts.map(a=>({code:a.code,severity:a.severity,action:actionCatalog[a.code]??'Review this policy alert.',explanation:descriptions[a.code]??'Review the recorded policy finding.'}));
 return {source,summary:priorities[0]?.explanation??'No active policy alerts in the observed data. This is not a safety guarantee.',priorities};
}
export function fallbackBrief(scan){
 const critical=scan.alerts.filter(a=>a.severity==='critical');
 const other=scan.alerts.filter(a=>a.severity!=='critical');
 return briefFor([...critical,...other.slice(0,5)],'deterministic rules');
}
export async function explainScan(scan,{provider=process.env.AI_PROVIDER||'openai',key,model,fetcher=fetch}={}){
 const groq=provider==='groq';
 if(!groq&&provider!=='openai')return fallbackBrief(scan);
 key??=groq?process.env.GROQ_API_KEY:process.env.OPENAI_API_KEY;
 model??=groq?(process.env.GROQ_MODEL||'openai/gpt-oss-20b'):(process.env.OPENAI_MODEL||'gpt-4.1-mini');
 if(!key)return fallbackBrief(scan);
 // Minimize data disclosed: only deterministic policy findings; no addresses or API keys.
 const facts=scan.alerts.slice(0,30).map((a,i)=>({index:i,code:a.code,severity:a.severity,coverage:a.coverage??null,weight:a.weight??null,ratio:a.ratio??null}));
 if(!facts.length)return fallbackBrief(scan);
 const schema={type:'object',properties:{priorityIndexes:{type:'array',items:{type:'integer'}}},required:['priorityIndexes'],additionalProperties:false};
 try{
 const instructions='Prioritize the provided treasury policy findings. Explain uncertainty in simple language. Do not invent prices, numerical claims, facts or forecasts. Do not recommend transactions. Never override severity. Return only indexes of up to five existing findings, ordered by priority.';
 const input=JSON.stringify(facts);
 const body=groq?{model,messages:[{role:'system',content:instructions},{role:'user',content:input}],max_completion_tokens:1024,reasoning_effort:'low',response_format:{type:'json_schema',json_schema:{name:'treasury_brief',strict:true,schema}}}:{model,store:false,max_output_tokens:400,instructions,input,text:{format:{type:'json_schema',name:'treasury_brief',strict:true,schema}}};
 const endpoint=groq?'https://api.groq.com/openai/v1/chat/completions':'https://api.openai.com/v1/responses';
 const res=await fetcher(endpoint,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},signal:AbortSignal.timeout(20000),redirect:'error',body:JSON.stringify(body)});
 if(!res.ok)throw Error('Provider unavailable');
 const payload=await res.json();
 const raw=groq?payload.choices?.[0]?.message?.content:payload.output?.flatMap(x=>x.content??[]).find(x=>x.type==='output_text')?.text;
 const result=JSON.parse(raw);
 if(!Array.isArray(result.priorityIndexes)||result.priorityIndexes.length===0||result.priorityIndexes.length>5||result.priorityIndexes.some(i=>!Number.isInteger(i)||i<0||i>=facts.length)||new Set(result.priorityIndexes).size!==result.priorityIndexes.length)throw Error('Invalid model output');
 // Preserve all critical alerts even if omitted by model.
 const indexes=[...new Set([...facts.filter(a=>a.severity==='critical').map(a=>a.index),...result.priorityIndexes])];
 return briefFor([...indexes.map(i=>scan.alerts[i]),...scan.alerts.slice(30).filter(a=>a.severity==='critical')],groq?'Groq model':'OpenAI model');
 }catch{return {...fallbackBrief(scan),note:'AI explanation unavailable; deterministic findings retained.'};}
}
