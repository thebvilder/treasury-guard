import {authorized} from '../../../src/hosted-auth.mjs';
import {hostedTick} from '../../../src/hosted-monitor.mjs';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(req){if(!authorized(req.headers.get('authorization'),process.env.CRON_SECRET))return Response.json({error:'Unauthorized'},{status:401});try{return Response.json(await hostedTick());}catch{return Response.json({error:'Scheduled scan unavailable'},{status:502});}}
