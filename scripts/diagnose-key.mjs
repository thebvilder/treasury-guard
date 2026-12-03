const key=process.env.COINGECKO_API_KEY;
if (!key) { console.error('No key configured'); process.exit(1); }
try {
 const res=await fetch('https://pro-api.coingecko.com/api/v3/ping',{headers:{'x-cg-pro-api-key':key},signal:AbortSignal.timeout(15000),redirect:'error'});
 let body={}; try {body=await res.json()} catch {}
 const rawCode=body?.status?.error_code ?? body?.error_code;
 const code=/^\d{4,5}$/.test(String(rawCode))?String(rawCode):'not supplied';
 console.log('CoinGecko HTTP '+res.status+' | API error code: '+code);
 if(res.ok) console.log('Pro API authentication succeeded.');
 else if(code==='10010'||code==='10011') console.log('Key type / API endpoint mismatch. Check your Analyst plan and key.');
 else if(res.status===401) console.log('Key not accepted. Verify the exact API key in the CoinGecko developer dashboard.');
 else if(res.status===429) console.log('Rate limit reached. Wait before retrying.');
 if(!res.ok) process.exitCode=1;
} catch {console.error('Connection failed or timed out.');process.exitCode=1;}
