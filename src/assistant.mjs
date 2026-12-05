// Read-only, deterministic financial answers. AI may classify the question, never supply numbers.
import {reservePlan} from './reserves.mjs';
export const intents=['payroll','risk','next','holdings','stress','reserve','expense','asset','sources','compare','education','help'];
const money=n=>Number.isFinite(n)?n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}):'unknown';
const pct=n=>Number.isFinite(n)?(n*100).toFixed(1)+'%':'unknown';
export const blockedQuestion=question=>/\b(buy|sell|trade|transfer|send|execute|swap|invest|withdraw|sign|password|secret|key|seed|predict|forecast)\b/i.test(question);
export function classifyQuestion(question){
 const q=String(question).toLowerCase();
 if(blockedQuestion(q))return 'help';
 if(/\b(what is|what are|explain|meaning|define|how does|how do)\b/.test(q)&&/\b(coverage|stablecoin|usdc|solana|concentration|liquidity|reserve|stress test|treasury guard)\b/.test(q))return 'education';
 if(/\b(source|sources|data|coingecko|updated|freshness|timestamp|reliable|stale)\b/.test(q))return 'sources';
 if(/\b(spend|expense|purchase|payment|invoice|bill|vendor)\b/.test(q)&&/\d/.test(q))return 'expense';
 if(/\b(what if|drop|fall|falls|fell|crash|stress|shock|decline|depeg|lose|loses)\b/.test(q))return 'stress';
 if(/\b(reserve|reserves|set aside|free cash|headroom|spare|buffer|how much can|spending|spend|available to pay)\b/.test(q))return 'reserve';
 if(/\b(compare|difference|changed|previous|earlier|before|versus)\b/.test(q))return 'compare';
 if(/\b(what should|next step|review|do next|action|recommend|advice|prepare|how can)\b/.test(q))return 'next';
 if(/\b(risk|alert|warning|danger|why|safe|breach|critical|go wrong|problem|problems)\b/.test(q))return 'risk';
 if(/\b(payroll|payday|employees|salary|salaries|afford|cover|wages|staff|pay my team|pay our team|pay the team)\b/.test(q))return 'payroll';
 if(/\b(sol|usdc|asset|token|concentration|allocation|percentage|share)\b/.test(q))return 'asset';
 if(/\b(holding|holdings|balance|portfolio|assets|worth|total|money)\b/.test(q))return 'holdings';
 return 'help';
}
const labels={CONCENTRATION:'Too much money in one asset. Review the concentration with your finance team.',PAYROLL_COVERAGE:'There is not enough money approved for payroll. Verify available funds and your payroll amount.',PROJECTED_PAYROLL_SHORTFALL:'A simulated price drop could leave payroll underfunded. Review a backup plan.',UNPRICED_ASSET:'Some asset prices are missing or outdated. Do not treat the known balance as the complete total.',RESERVE_UNPRICED:'Some payroll assets have missing prices. Confirm prices before relying on coverage.',POOL_DEPTH_EXPOSURE:'A large holding may be difficult to sell. Pool balances are not executable prices.'};
const help='I can explain staff pay, money set aside, spending, crypto prices and warnings. Try a specific amount or crypto name, or turn on AI help for other questions. I cannot execute transactions, predict prices or give personalized trading instructions.';
export function contextualQuestion(question,previous=''){
 const q=question.trim(),p=String(previous);
 if(/^\s*(and |what about |how about |instead )/i.test(q)&&classifyQuestion(p)==='stress'){
  const pct=q.match(/-?\d+(?:\.\d+)?\s*%/);
  const old=p.match(/-?\d+(?:\.\d+)?\s*%/);
  if(pct&&old&&!/\b(sol|usdc|all|every)\b/i.test(q))return p.replace(old[0],pct[0]);
  const token=q.match(/\b(SOL|USDC)\b/i);
  if(token&&old&&!pct)return 'What if '+token[0]+' drops by '+old[0]+'?';
 }
 if(/^\s*(and |what about |how about |instead )/i.test(q)&&classifyQuestion(p)==='expense'){
  const amount=q.match(/-?\$?\d[\d,]*(?:\.\d{1,2})?/);
  if(amount)return 'Can I spend '+amount[0]+' from payroll funds?';
 }
 return q;
}
export function answerQuestion(question,scan,{intent=classifyQuestion(question),payrollUsd}={}){
 if(blockedQuestion(question))return help;
 const r=scan?.report;if(!r)return 'Run a treasury check first so I can answer using its results.';
 const demo=scan.demo===true;
 const prefix=demo?'In this example, ':'In your last wallet check, ';
 const target=demo?10000:Number(scan.payrollUsd??payrollUsd);
 const validTarget=Number.isFinite(target)&&target>0;
 const covered=!r.reserveIncomplete&&Number.isFinite(r.coverage);
 const actualTarget=covered&&r.coverage>0?r.reserve/r.coverage:validTarget?target:null;
 const list=(scan.alerts??[]).map(a=>labels[a.code]).filter(Boolean);
 if(intent==='education'){
  const q=question.toLowerCase();
  if(q.includes('stablecoin')||q.includes('usdc'))return 'A stablecoin aims to track a reference currency, but its market price can still change. Treasury Guard checks the observed USD value rather than assuming a fixed price.';
  if(q.includes('liquidity'))return 'Liquidity is how easily an asset can be exchanged. Observed trading pool balances give context, not a guaranteed sale price or executable quote.';
  if(q.includes('concentration'))return 'Concentration means too much of the treasury depends on one asset. A price change in that asset can affect the whole business.';
  if(q.includes('coverage'))return 'Payroll coverage is known eligible payroll funds divided by the planned payroll amount. 100% means the modeled obligation is covered at the observed prices, not a guarantee.';
  if(q.includes('reserve'))return 'A reserve is money designated for a future obligation. Our simulator checks proposed spending against a minimum; it does not enforce locks or protect value from price drops.';
  if(q.includes('stress'))return 'A stress test applies a hypothetical price change to observed assets and recalculates the balance and payroll coverage. It is not a forecast.';
  return 'Treasury Guard monitors Solana wallet balances and CoinGecko market data, evaluates business risk rules, and provides read-only alerts and reserve-policy simulations.';
 }
 if(intent==='sources')return demo?'This is a made-up example with fixed amounts and prices. Live wallet checks use Solana RPC and CoinGecko price data. No live price is implied here.': 'This wallet check uses Solana RPC balances and CoinGecko market data. '+(scan.at?'Scan time: '+scan.at+'. ':'')+(r.incomplete?'Some prices were missing or stale, so the total is incomplete.':'Known prices are used in the calculation.')+' Observed pool reserves are not executable liquidity.';
 if(intent==='reserve'||intent==='expense'){
  if(!covered||!Number.isFinite(actualTarget)||actualTarget<=0||r.reserveIncomplete)return 'Payroll reserve coverage cannot be verified. Confirm the payroll amount and current reserve prices first.';
  if(intent==='reserve')return prefix+'you need '+money(actualTarget)+', you have '+money(r.reserve)+', and the extra money in this fund is '+money(Math.max(0,r.reserve-actualTarget))+'. '+(r.reserve<actualTarget?'You are short by '+money(actualTarget-r.reserve)+'. ':'')+'This is a plan, not a real lock or a promise of what you can sell your crypto for.';
  const matches=[...question.matchAll(/(?:\$\s*)?(\d(?:[\d,]*\d)?(?:\.\d{1,2})?)(?![\d.])/g)];
  if(matches.length!==1||/%|[-−]\s*\$?\d|€|£|₦|\b(?:eur|gbp|ngn|sol|usdc)\b/i.test(question))return 'Enter one proposed expense in USD, such as “Can I spend $500 from payroll funds?”';
  const rawAmount=matches[0][1];
  if(rawAmount.includes(',')&&!/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(rawAmount))return 'Enter one proposed expense in USD, such as “Can I spend $500 from payroll funds?”';
  const amount=rawAmount.replaceAll(',','');
  const plan=reservePlan(r,actualTarget.toFixed(2),amount);
  if(plan.decision==='invalid'||plan.decision==='unknown')return plan.reason;
  return prefix+(plan.decision==='review'?'your spending rule would allow review of ':'your spending rule would block ')+money(plan.payment)+' from the staff pay fund. '+(plan.decision==='review'?'You would still have enough to pay your team. A person must approve it.':'You would leave too little money to pay your team.')+(plan.remaining>=0?' Money left after this example expense: '+money(plan.remaining)+'.':'')+' No funds are moved.';
 }
 if(intent==='asset'){
  const q=question.toLowerCase(),positions=r.positions??[];
  const named=positions.filter(p=>p.symbol&&new RegExp('(?:^|[^a-z0-9])'+p.symbol.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&')+'(?:$|[^a-z0-9])','i').test(q));
  const selected=named.length?named:positions.slice(0,6);
  if(!selected.length)return 'No eligible asset observations are available in this check.';
  return prefix+selected.map(p=>(p.symbol??p.id)+': '+money(p.value)+(Number.isFinite(p.weight)?' ('+pct(p.weight)+' of known total)':'')+(p.payrollEligible?' — marked for staff pay.':' — not marked for staff pay.')).join(' ')+(r.incomplete?' Allocation is incomplete because some prices are unknown.':'');
 }
 if(intent==='compare'&&r.reserveIncomplete)return prefix+'payroll reserve and modeled decline are unknown because eligible asset prices are missing.';
 if(intent==='compare')return prefix+'current payroll coverage is '+pct(r.coverage)+' and coverage under the configured price-drop example is '+pct(r.stressedCoverage)+'. '+(Number.isFinite(r.reserve)&&Number.isFinite(r.stressedReserve)?'The modeled reserve decline is '+money(Math.max(0,r.reserve-r.stressedReserve))+'. ':'')+'The two figures compare current observed prices with a hypothetical stress scenario, not historical performance.';
 if(intent==='payroll'){
  if(!covered||!Number.isFinite(actualTarget))return prefix+'payroll coverage cannot be confirmed. Check missing prices and your payroll amount.';
  const gap=Math.max(0,actualTarget-r.reserve);
  return prefix+'you have '+money(r.reserve)+' set aside to pay a '+money(actualTarget)+' staff pay bill ('+pct(r.coverage)+'). '+(gap>0?'You are '+money(gap)+' short.':'You can pay your team in this example, with '+money(Math.max(0,r.reserve-actualTarget))+' remaining.')+' This check uses known prices and is not a guarantee.';
 }
 if(intent==='risk'||intent==='next')return prefix+(list.length?list.join(' '):'these checks found no problems. Keep checking your money and staff pay needs. Things can still change.');
 if(intent==='holdings')return prefix+'the known balance is '+money(r.total)+'. '+(r.incomplete?'Some prices are missing, so this is not the complete total. ':'')+(r.reserveIncomplete?'Eligible payroll reserve is unknown because prices are missing.':'Of that, '+money(r.reserve)+' is approved for payroll.');
 if(intent==='stress'){
  const q=String(question).toLowerCase();if(/\b(rise|rises|increase|increases|up|gain|gains)\b/.test(q))return 'This calculator models price declines, not increases. Specify a hypothetical drop in an asset.';
  const matches=[...q.matchAll(/(-?\d+(?:\.\d+)?)\s*%/g)],match=matches[0];
  if(matches.length>1)return 'Please enter one price-drop percentage at a time.';
  if(!match&&r.reserveIncomplete)return prefix+'stressed payroll reserve is unknown because eligible asset prices are missing.';
  if(!match)return prefix+'the example price drop leaves '+money(r.stressedReserve)+' for staff pay, covering '+pct(r.stressedCoverage)+' of staff pay. This is an example, not a prediction.';
  const drop=Number(match[1])/100;if(!Number.isFinite(drop)||drop<0||drop>1)return 'Enter a price drop between 0% and 100%.';
  // Only named assets or an explicitly requested all-assets stress; never silently stress the wrong holding.
  const named=(r.positions??[]).filter(p=>typeof p.symbol==='string'&&p.symbol.length>0&&new RegExp('(?:^|[^a-z0-9])'+p.symbol.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:$|[^a-z0-9])','i').test(question));
  const all=/\b(all|every|whole)\b/.test(q);
  if(!named.length&&!all)return 'Which asset should I test? Try “What if SOL drops by 20%?” or “What if all assets fall by 20%?”';
  if(r.incomplete||r.reserveIncomplete)return 'Some prices are missing, so I cannot check this example accurately.';
  const affected=all?r.positions:named;
  const totalLoss=affected.reduce((a,p)=>a+(p.value??0)*drop,0);
  const reserveLoss=affected.filter(p=>p.payrollEligible===true).reduce((a,p)=>a+(p.reserveValue??0)*drop,0);
  const newReserve=Math.max(0,r.reserve-reserveLoss);
  return 'Hypothetically, a '+match[1]+'% fall in '+(all?'all assets':named.map(p=>p.symbol).join(', '))+' would reduce the money we can count to '+money(r.total-totalLoss)+' and money set aside for staff pay to '+money(newReserve)+'. '+(Number.isFinite(actualTarget)&&actualTarget>0?'That pays '+pct(newReserve/actualTarget)+' of staff pay. ':'Payroll coverage is unknown. ')+'This is not a price prediction.';
 }
 return help;
}
