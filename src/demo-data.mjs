// Pure fictional scenario data, generated from the existing risk engine.
// No HTTP calls or live observations; the demo can render on first paint.
import {evaluate} from './risk.mjs';
export const demoPolicy={payrollUsd:10000,maxConcentration:.6,minPayrollCoverage:1};
const assets=[{id:'native-sol',symbol:'SOL',units:100,priceUsd:150,shock:.25,payrollEligible:false},{id:'usd-coin',symbol:'USDC',units:11000,priceUsd:1,shock:.05,payrollEligible:true}];
const labels={CONCENTRATION:'Asset concentration exceeds the policy limit.',PAYROLL_COVERAGE:'Current eligible payroll reserves are below target.',PROJECTED_PAYROLL_SHORTFALL:'A hypothetical price drop would leave payroll underfunded.'};
export const demoAssets=step=>assets.map(a=>a.id==='usd-coin'?{...a,shock:step===0?.05:.15,priceUsd:step===2?.83:1}:a);
const key=a=>JSON.stringify([a.code,a.asset??null]);
export function instantDemo(step){
 if(![0,1,2].includes(step))throw Error('Invalid scenario step');
 let prev=[],history=[],result;
 for(let i=0;i<=step;i++){
  const report=evaluate(demoAssets(i),demoPolicy);
  const alerts=report.alerts,events=[];
  for(const a of alerts){const old=prev.find(x=>key(x)===key(a));if(!old||old.severity!==a.severity)events.push({type:old?'severity_changed':'opened',key:key(a),alert:a});}
  for(const a of prev)if(!alerts.some(x=>key(x)===key(a)))events.push({type:'resolved',key:key(a),alert:a});
  history=[...history,...events];prev=alerts;
  const priorities=[...alerts].sort((a,b)=>Number(b.severity==='critical')-Number(a.severity==='critical')).map(a=>({code:a.code,severity:a.severity,action:'Review the recorded finding with your finance team.',explanation:labels[a.code]}));
  result={demo:true,step:i,wallet:'simulated',report,alerts,events,history,liquidity:{results:[],alerts:[]},brief:{source:'deterministic rules',summary:priorities[0]?.explanation??'No risks detected by these checks.',priorities}};
 }
 return result;
}
