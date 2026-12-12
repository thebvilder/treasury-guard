import {outlook} from './intelligence.mjs';
import {USDC_MINT} from './solana.mjs';

export function compare(report,payroll,days,interval,spend,blocked){
 const before=outlook(report,payroll,days,interval,0);
 const after=outlook(report,payroll,days,interval,spend);
 if(!before||!after||!Number.isInteger(blocked)||blocked<0||blocked>100)return null;
 const unavailable=report.reserve*blocked/100;
 const disruption=outlook({...report,reserve:report.reserve-unavailable,
   stressedReserve:report.stressedReserve*(1-blocked/100)},payroll,days,interval,spend);
 if(!disruption)return null;
 const usdc=report.positions.filter(p=>p.payrollEligible&&[USDC_MINT,'usd-coin'].includes(p.id))
   .reduce((n,p)=>n+p.reserveValue,0);
 const headroom=Math.floor((report.stressedReserve-payroll-spend)*100+1e-7)/100;
 return {before,after,disruption,unavailable,usdc,headroom,
  action:disruption.stress?.day<=days?'Review funding before payment. The combined scenario leaves the next payroll or today’s payment uncovered.':after.action};
}
export function replay(prices,units,target){
 const points=Object.entries(prices).sort(([a],[b])=>a.localeCompare(b)).map(([day,price])=>({day,value:price*units}));
 if(!points.length||!Number.isFinite(units)||units<0||!Number.isFinite(target)||target<=0||
    points.some(p=>!Number.isFinite(p.value)))return null;
 const low=points.reduce((a,b)=>a.value<b.value?a:b);
 const first=points.find(p=>p.value<target);
 const recovery=first&&points.find(p=>p.day>first.day&&p.value>=target);
 return {points,low,first,recovery};
}
