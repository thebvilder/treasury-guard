import {randomBytes} from 'node:crypto';
const raw=process.argv[2];
if(!raw)throw Error('Provide the production domain confirmed in your Vercel dashboard');
const base=new URL(raw);
if(base.protocol!=='https:'||!base.hostname.endsWith('.vercel.app')||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('Expected a Vercel HTTPS project origin');
const get=async(path,token)=>fetch(new URL(path,base),{headers:token?{Authorization:'Bearer '+token}:{},redirect:'error',signal:AbortSignal.timeout(20000)});
const page=await get('/');
if(!page.ok||!(await page.text()).includes('Treasury Guard'))throw Error('Deployment did not return Treasury Guard');
console.log('Public page: verified');
const d=await get('/api/demo?step=1');const demo=await d.json();
if(!d.ok||demo.demo!==true||!demo.alerts?.some(a=>a.code==='PROJECTED_PAYROLL_SHORTFALL'))throw Error('Demo scenario unavailable');
console.log('Public simulated early warning: verified');
const denied=await get('/api/monitor');
if(denied.status!==401)throw Error('Monitor access is not correctly restricted');
console.log('Unauthorized monitor: rejected');
const token=process.env.DEMO_ACCESS_TOKEN;
if(!token)throw Error('Preview access token unavailable');
const status=await get('/api/monitor',token);
if(!status.ok)throw Error('Authorized database state HTTP '+status.status);
const state=await status.json();
console.log('Hosted database state: verified; monitor enabled:',state.running===true);
if(process.argv.includes('--live')){
 const bytes=randomBytes(32);let n=BigInt('0x'+bytes.toString('hex')),wallet='',alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
 while(n){wallet=alphabet[Number(n%58n)]+wallet;n/=58n;}for(const b of bytes){if(b!==0)break;wallet='1'+wallet;}
 const r=await fetch(new URL('/api/scan',base),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({wallet,payrollUsd:10000}),redirect:'error',signal:AbortSignal.timeout(90000)});
 if(!r.ok)throw Error('Hosted live scan HTTP '+r.status);
 const data=await r.json();
 console.log('Live scan: verified; synthetic test address only');
 console.log('AI priority source:',data.brief?.source??'unavailable');
 if(data.brief?.source!=='Groq model')process.exitCode=1;
}
