// Read-only, deterministic financial answers. AI may classify the question, never supply numbers.
export const intents=['payroll','risk','next','holdings','stress','help'];
const money=n=>Number.isFinite(n)?n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}):'unknown';
const pct=n=>Number.isFinite(n)?(n*100).toFixed(1)+'%':'unknown';
export const blockedQuestion=question=>/\b(buy|sell|trade|transfer|send|execute|swap|invest|withdraw|sign|password|secret|key|seed|predict|forecast)\b/i.test(question);
export function classifyQuestion(question){
 const q=String(question).toLowerCase();
 if(blockedQuestion(q))return 'help';
 if(/\b(what if|drop|fall|falls|fell|crash|stress|shock|decline|depeg|lose|loses)\b/.test(q))return 'stress';
 if(/\b(what should|next step|review|do next|action|recommend|advice|prepare|how can)\b/.test(q))return 'next';
 if(/\b(risk|alert|warning|danger|why|safe|breach|critical)\b/.test(q))return 'risk';
 if(/\b(payroll|payday|employees|salary|salaries|afford|cover|wages|staff)\b/.test(q))return 'payroll';
 if(/\b(holding|holdings|balance|portfolio|assets|worth|allocation|total|money)\b/.test(q))return 'holdings';
 return 'help';
}
const labels={CONCENTRATION:'Too much money in one asset. Review the concentration with your finance team.',PAYROLL_COVERAGE:'There is not enough money approved for payroll. Verify available funds and your payroll amount.',PROJECTED_PAYROLL_SHORTFALL:'A simulated price drop could leave payroll underfunded. Review a backup plan.',UNPRICED_ASSET:'Some asset prices are missing or outdated. Do not treat the known balance as the complete total.',RESERVE_UNPRICED:'Some payroll assets have missing prices. Confirm prices before relying on coverage.',POOL_DEPTH_EXPOSURE:'A large holding may be difficult to sell. Pool balances are not executable prices.'};
const help='I can explain your payroll coverage, holdings, alerts, next steps to review, and hypothetical price drops. I cannot execute transactions, predict prices or give personalized trading instructions.';
export function answerQuestion(question,scan,{intent=classifyQuestion(question),payrollUsd}={}){
 if(blockedQuestion(question))return help;
 const r=scan?.report;if(!r)return 'Run a treasury check first so I can answer using its results.';
 const demo=scan.demo===true;
 const prefix=demo?'In this demo, ':'In the last wallet check, ';
 const target=demo?10000:Number(scan.payrollUsd??payrollUsd);
 const validTarget=Number.isFinite(target)&&target>0;
 const covered=Number.isFinite(r.coverage);
 const actualTarget=covered&&r.coverage>0?r.reserve/r.coverage:validTarget?target:null;
 const list=(scan.alerts??[]).map(a=>labels[a.code]).filter(Boolean);
 if(intent==='payroll'){
  if(!covered||!Number.isFinite(actualTarget))return prefix+'payroll coverage cannot be confirmed. Check missing prices and your payroll amount.';
  const gap=Math.max(0,actualTarget-r.reserve);
  return prefix+'you have '+money(r.reserve)+' approved for a '+money(actualTarget)+' payroll ('+pct(r.coverage)+'). '+(gap>0?'You are '+money(gap)+' short.':'You can cover the modeled payroll amount today, with '+money(Math.max(0,r.reserve-actualTarget))+' remaining.')+' This is a check of known funds, not a guarantee.';
 }
 if(intent==='risk'||intent==='next')return prefix+(list.length?list.join(' '):'no alerts were found by these checks. Keep checking balances and payroll needs; this is not a guarantee of safety.');
 if(intent==='holdings')return prefix+'the known balance is '+money(r.total)+'. '+(r.incomplete?'Some prices are missing, so this is not the complete total. ':'')+'Of that, '+money(r.reserve)+' is approved for payroll. '+(r.reserveIncomplete?'Some payroll asset prices are missing.':'');
 if(intent==='stress'){
  const q=String(question).toLowerCase(),matches=[...q.matchAll(/(-?\d+(?:\.\d+)?)\s*%/g)],match=matches[0];
  if(matches.length>1)return 'Please enter one price-drop percentage at a time.';
  if(!match)return prefix+'the built-in price-drop example leaves '+money(r.stressedReserve)+' in payroll funds, covering '+pct(r.stressedCoverage)+' of payroll. This is an example, not a prediction.';
  const drop=Number(match[1])/100;if(!Number.isFinite(drop)||drop<0||drop>1)return 'Enter a price drop between 0% and 100%.';
  // Only named assets or an explicitly requested all-assets stress; never silently stress the wrong holding.
  const named=(r.positions??[]).filter(p=>typeof p.symbol==='string'&&p.symbol.length>0&&new RegExp('(?:^|[^a-z0-9])'+p.symbol.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:$|[^a-z0-9])','i').test(question));
  const all=/\b(all|every|whole)\b/.test(q);
  if(!named.length&&!all)return 'Which asset should I test? Try “What if SOL drops by 20%?” or “What if all assets fall by 20%?”';
  if(r.incomplete||r.reserveIncomplete)return 'Some prices are missing, so I cannot reliably calculate this custom scenario.';
  const affected=all?r.positions:named;
  const totalLoss=affected.reduce((a,p)=>a+(p.value??0)*drop,0);
  const reserveLoss=affected.filter(p=>p.payrollEligible===true).reduce((a,p)=>a+(p.reserveValue??0)*drop,0);
  const newReserve=Math.max(0,r.reserve-reserveLoss);
  return 'Hypothetically, a '+match[1]+'% fall in '+(all?'all assets':named.map(p=>p.symbol).join(', '))+' would reduce the known balance to '+money(r.total-totalLoss)+' and money approved for payroll to '+money(newReserve)+'. '+(Number.isFinite(actualTarget)&&actualTarget>0?'That covers '+pct(newReserve/actualTarget)+' of payroll. ':'Payroll coverage is unknown. ')+'This is not a price prediction.';
 }
 return help;
}
