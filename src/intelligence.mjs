// Compare consecutive scan observations only within the same monitoring series.
export function observe(wallet,report,previous){
 const units=report.positions?.find(p=>p.id==='native-sol')?.units;
 const time=Date.parse(report.observedAt);
 const old=previous?.wallet===wallet?previous.report?.behaviour:null;
 const elapsed=time-old?.time;
 if(!Number.isFinite(time)||!Number.isFinite(units)||units<0)return null;
 const fresh={time,units,changes:[],drop:null,unusual:false};
 if(!old||elapsed<240000||elapsed>600000||!Number.isFinite(elapsed))return fresh;
 const drop=old.units-units;
 const history=old.changes;
 const sorted=history.slice().sort((a,b)=>a-b);
 const median=sorted.length>=12?(sorted[Math.floor(sorted.length/2)]+sorted[Math.floor((sorted.length-1)/2)])/2:null;
 const unusual=median!==null && drop>=1 && drop>=old.units*.25 && drop>3*median;
 return {time,units,drop,median,unusual,changes:[...history,Math.abs(drop)].slice(-96)};
}

export function outlook(report,payroll,days,interval,extra){
 const cents=n=>Math.floor(n*100+1e-7);
 const valid=n=>Number.isFinite(n)&&n>=0&&Number.isSafeInteger(cents(n));
 if(!report||report.reserveIncomplete||![report.reserve,report.stressedReserve,payroll,extra].every(valid)
    ||![days,interval].every(Number.isSafeInteger)||days<0||days>365||interval<1||interval>365
    ||cents(payroll)<1||[payroll,extra].some(n=>Math.abs(n*100-cents(n))>1e-6))return null;
 function firstGap(balance){
   let left=cents(balance)-cents(extra);
   if(left<0)return {day:0,gap:-left/100};
   for(let d=days;d<=365;d+=interval){
     left-=cents(payroll);
     if(left<0)return {day:d,gap:-left/100};
   }
   return null;
 }
 const base=firstGap(report.reserve),stress=firstGap(report.stressedReserve);
 const action=base?.day===0?'Verify available funds and today’s obligations before approving payments.':
   base?'Confirm incoming funds and review commitments before day '+base.day+'.':
   stress?'Review the contingency plan for a price decline.':'Recheck assumptions when payment dates or reserves change.';
 return {base,stress,action};
}
