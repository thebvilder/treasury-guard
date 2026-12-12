// Operator-only destinations. Never include addresses, tokens or raw provider errors.
export function digest(scan,policy){
 const r=scan.report;
 const known=!r.reserveIncomplete&&Number.isFinite(r.reserve)&&Number.isFinite(r.stressedReserve);
 const pay=policy?.payrollUsd;
 return ['Treasury Guard · '+scan.at,
  known?'Eligible USD '+r.reserve.toFixed(2)+' · Stressed USD '+r.stressedReserve.toFixed(2):'Reserve coverage unavailable',
  known&&pay>0?'Payroll target USD '+pay.toFixed(2)+' · '+(r.reserve<pay?'Verify funding now':r.stressedReserve<pay?'Review contingency funding':'Covered at current and stressed marks'):'Verify payroll inputs',
  'Active checks: '+(scan.alerts.map(a=>a.code).join(', ')||'None'),
  'Review the dashboard before acting. Stress values are hypothetical.'].join('\n');
}
export async function dispatch(scan,env=process.env,send=fetch){
 if(env.TG_SEND_ENABLED!=='true')return;
 const daily=scan.report.dailyBrief;
 const events=scan.events.filter(e=>e.type==='opened'||e.type==='severity_changed');
 if(!daily&&!events.length)return;
 const text=[...events.map(e=>'Review '+e.alert.code+' ('+e.alert.severity+')'),daily||'Treasury Guard · Review the latest scan.'].join('\n');
 const jobs=[];
 function add(channel,url,body,headers={}){
  jobs.push((async()=>{
   try{
    const res=await send(url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(6000)});
    if(!res.ok||(channel==='Telegram'&&!(await res.json()).ok))throw Error();
    return {channel,ok:true};
   }catch{return {channel,ok:false};}
  })());
 }
 if(/^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9_/-]+$/.test(env.TG_SLACK_URL||''))add('Slack',env.TG_SLACK_URL,{text});
 if(env.TG_BOT_TOKEN&&env.TG_CHAT_ID)add('Telegram','https://api.telegram.org/bot'+env.TG_BOT_TOKEN+'/sendMessage',{chat_id:env.TG_CHAT_ID,text});
 if(env.TG_RESEND_KEY&&env.TG_FROM&&env.TG_TO)add('Email','https://api.resend.com/emails',{from:env.TG_FROM,to:[env.TG_TO],subject:'Treasury Guard · '+(events.length?'Review required':'Daily briefing'),text},{Authorization:'Bearer '+env.TG_RESEND_KEY});
 return Promise.all(jobs);
}
