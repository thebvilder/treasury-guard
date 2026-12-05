import {authorized,validPolicyBody} from '../../../src/hosted-auth.mjs';
import {isAddress} from '../../../src/solana.mjs';
import {monitorOnce} from '../../../src/monitor.mjs';
import {explainScan} from '../../../src/agent.mjs';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(req){
 if(!authorized(req.headers.get('authorization'),process.env.DEMO_ACCESS_TOKEN))return Response.json({error:'Live preview access required.'},{status:401});
 let body;
 try{body=await req.json();}catch{return Response.json({error:'Invalid JSON body.'},{status:400});}
 if(!validPolicyBody(body)||!isAddress(body.wallet))return Response.json({error:'Invalid wallet or payroll.'},{status:400});
 try{
 const result=await monitorOnce({wallet:body.wallet,policy:{payrollUsd:body.payrollUsd,maxConcentration:.6,minPayrollCoverage:1}});
 return Response.json({...result,brief:await explainScan(result),demo:false});
 }catch{return Response.json({error:'Live data unavailable. Retry later.'},{status:502});}
}
