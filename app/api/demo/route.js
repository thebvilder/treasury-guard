import {scenarioStep} from '../../../src/scenario.mjs';
import {fallbackBrief} from '../../../src/agent.mjs';
export async function GET(req){
 const n=Number(new URL(req.url).searchParams.get('step')??0);
 if(![0,1,2].includes(n))return Response.json({error:'Invalid step'},{status:400});
 let previous=null;for(let i=0;i<=n;i++)previous=await scenarioStep(i,previous);
 // Public deterministic demo does not consume live API quota.
 return Response.json({...previous,brief:fallbackBrief(previous)});
}
