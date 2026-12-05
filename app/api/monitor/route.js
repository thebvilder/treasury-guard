import {authorized,validPolicyBody} from '../../../src/hosted-auth.mjs';
import {isAddress} from '../../../src/solana.mjs';
import {configureMonitor,hostedState,stopHostedMonitor} from '../../../src/hosted-monitor.mjs';
export const runtime='nodejs';
const allowed=req=>authorized(req.headers.get('authorization'),process.env.DEMO_ACCESS_TOKEN);
const denied=()=>Response.json({error:'Live preview access required.'},{status:401});
export async function GET(req){if(!allowed(req))return denied();try{return Response.json(await hostedState());}catch{return Response.json({error:'Monitor unavailable'},{status:502});}}
export async function POST(req){
 if(!allowed(req))return denied();
 let body;
 try{body=await req.json();}catch{return Response.json({error:'Invalid JSON body'},{status:400});}
 if(!validPolicyBody(body)||!isAddress(body.wallet))return Response.json({error:'Invalid wallet or payroll'},{status:400});
 try{await configureMonitor(body.wallet,{payrollUsd:body.payrollUsd,maxConcentration:.6,minPayrollCoverage:1});return Response.json({running:true});}catch{return Response.json({error:'Monitor unavailable'},{status:502});}
}
export async function DELETE(req){if(!allowed(req))return denied();try{await stopHostedMonitor();return Response.json({running:false});}catch{return Response.json({error:'Monitor unavailable'},{status:502});}}
