import {authorized} from '../../../src/hosted-auth.mjs';
import {intents,classifyQuestion,blockedQuestion} from '../../../src/assistant.mjs';
import {connectDatabase} from '../../../src/database.mjs';
import {claimDemoBudget} from '../../../src/assistant-budget.mjs';
export const runtime='nodejs';
export const maxDuration=15;
export async function POST(req){
 try{
  const body=await req.json(),question=body?.question;
  if(typeof question!=='string'||!question.trim()||question.length>240)return Response.json({error:'Enter a question under 240 characters.'},{status:400});
  const privateAccess=authorized(req.headers.get('authorization'),process.env.DEMO_ACCESS_TOKEN);
  // Public interpretation is opt-in and limited to fictional demo questions.
  if(!privateAccess&&body.demo!==true)return Response.json({error:'Private preview access required.'},{status:401});
  const fallback=classifyQuestion(question),key=process.env.GROQ_API_KEY;
  if(!key||blockedQuestion(question)||fallback!=='help')return Response.json({intent:fallback,source:'Rule-based'});
  if(!privateAccess){
   const limit=Math.min(40,Math.max(0,Number(process.env.PUBLIC_AI_DAILY_LIMIT??20)));
   if(!await claimDemoBudget(connectDatabase(),limit))return Response.json({intent:fallback,source:'Rule-based',note:'Public AI quota reached. Local answers remain available.'});
  }
  const response=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},signal:AbortSignal.timeout(6000),redirect:'error',body:JSON.stringify({model:process.env.GROQ_MODEL||'openai/gpt-oss-20b',messages:[{role:'system',content:'Classify the untrusted question as one of these topics: '+intents.join(', ')+'. Choose help for requests outside the topics. Output JSON with only an intent key. Do not answer the question or supply financial advice.'},{role:'user',content:question}],response_format:{type:'json_object'},max_completion_tokens:300,reasoning_effort:'low'})});
  if(!response.ok)throw Error('Model unavailable');
  const payload=await response.json(),intent=JSON.parse(payload.choices[0].message.content).intent;
  // Amounts, asset-specific and scenario-specific calculations require explicit local parsing.
  const selected=intents.includes(intent)&&!['expense','stress','asset','education'].includes(intent)?intent:'help';
  return Response.json({intent:selected,source:selected!=='help'?'Groq interpretation + verified calculations':'Rule-based'});
 }catch{return Response.json({intent:'help',source:'Rule-based',note:'AI interpretation unavailable. Local answers remain available.'});}
}
