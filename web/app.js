const $=id=>document.getElementById(id);
const usd=n=>n===null||!Number.isFinite(n)?'Unknown':n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2});
const titles={CONCENTRATION:'Asset concentration exceeds policy',PAYROLL_COVERAGE:'Current payroll coverage below policy',PROJECTED_PAYROLL_SHORTFALL:'Potential payroll shortfall under stress',UNPRICED_ASSET:'Treasury valuation incomplete',RESERVE_UNPRICED:'Reserve coverage cannot be verified',POOL_DEPTH_EXPOSURE:'Position large relative to observed pool reserves'};
function element(tag,text,cls){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;}
function render(data){
 const r=data.report;
 $('mode').textContent=data.demo?'DEMO SCENARIO':'LIVE SCAN';
 $('total').textContent=usd(r.total);$('reserve').textContent=usd(r.reserve);$('stressed').textContent=usd(r.stressedReserve);$('count').textContent=data.alerts.length;
 $('coverage-note').textContent=r.incomplete?'Partial valuation':r.coverage===null?'Coverage unavailable':(r.coverage*100).toFixed(1)+'% payroll coverage';
 $('positions').replaceChildren();
 for(const p of r.positions.slice(0,100)){const div=element('div','','position');div.append(element('strong',p.symbol||p.id),element('span',usd(p.value)+' · '+p.units.toLocaleString()+' units'));$('positions').append(div);}
 $('timeline').replaceChildren();
 for(const event of (data.history??data.events??[]).slice(-8).reverse())$('timeline').append(element('p',event.type.toUpperCase()+' · '+(titles[event.alert.code]??event.alert.code)));
 $('alerts').replaceChildren();
 if(data.brief){$('alerts').append(element('p',data.brief.summary+' ('+data.brief.source+')'));}
 if(!data.alerts.length)$('alerts').append(element('p','No policy alerts in this scan. This is not a guarantee of safety.'));
 for(const a of data.alerts){const div=element('div','','alert '+a.severity);div.append(element('strong',titles[a.code]||a.code),element('span',a.severity.toUpperCase()+(a.asset?' · '+a.asset:'')));$('alerts').append(div);}
}
async function scan(demo){
 $('live').disabled=$('demo').disabled=true;$('status').textContent=demo?'Loading scenario…':'Reading blockchain and market data…';
 try{
 const response=await fetch(demo?'/api/demo':'/api/scan',{method:demo?'GET':'POST',headers:{'Content-Type':'application/json'},body:demo?undefined:JSON.stringify({wallet:$('wallet').value.trim(),payrollUsd:Number($('payroll').value)})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Scan failed');
 render(data);$('status').textContent=demo?'Illustrative balances; not live data.':'Live read-only scan completed.';
 }catch(e){$('status').textContent=e.message;}finally{$('live').disabled=$('demo').disabled=false;}
}
$('scan').addEventListener('submit',e=>{e.preventDefault();scan(false);});$('demo').addEventListener('click',()=>scan(true));scan(true);

let poll=null,storyTimer=null,storyRunning=false;
async function post(path,body={}){const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await res.json();if(!res.ok)throw Error(data.error||'Request failed');return data;}
async function refreshMonitor(){try{const s=await(await fetch('/api/monitor')).json();if(s.last)render({...s.last,demo:false});$('status').textContent=s.error??(s.busy?'Agent is scanning…':s.running?'Agent is monitoring. Next scan: '+new Date(s.nextScanAt).toLocaleTimeString():'Monitor stopped.');if(!s.running){clearInterval(poll);poll=null;$('start-monitor').disabled=false;$('stop-monitor').disabled=true;}}catch{$('status').textContent='Monitor status unavailable.';}}
$('start-monitor').addEventListener('click',async()=>{if(storyRunning)return;try{await post('/api/monitor/start',{wallet:$('wallet').value.trim(),payrollUsd:Number($('payroll').value)});$('start-monitor').disabled=true;$('stop-monitor').disabled=false;await refreshMonitor();poll=setInterval(refreshMonitor,2000);}catch(e){$('status').textContent=e.message;}});
$('stop-monitor').addEventListener('click',async()=>{try{await post('/api/monitor/stop');await refreshMonitor();}catch(e){$('status').textContent=e.message;}});
$('story').addEventListener('click',async()=>{if(storyRunning)return;if(poll){$('status').textContent='Stop live monitoring before the demo.';return;}storyRunning=true;$('story').disabled=true;$('start-monitor').disabled=true;$('live').disabled=true;$('demo').disabled=true;const finish=()=>{storyRunning=false;$('story').disabled=false;$('start-monitor').disabled=false;$('live').disabled=false;$('demo').disabled=false;};try{await post('/api/scenario/reset');let step=0;const advance=async()=>{try{const s=await post('/api/scenario');render(s);$('status').textContent=['Demo: reserves currently cover payroll. Agent monitoring automatically.','Demo: hypothetical stress triggers an early warning. No actual shortfall.','Demo: simulated price shock triggers a critical current-policy breach.'][step];if(++step<3)storyTimer=setTimeout(advance,4000);else finish();}catch(e){$('status').textContent=e.message;finish();}};await advance();}catch(e){$('status').textContent=e.message;finish();}});
