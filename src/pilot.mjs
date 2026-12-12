function amount(x){
 if(typeof x!=='string'||!/^\d{1,10}(\.\d{1,2})?$/.test(x))throw Error('Enter nonnegative USD amounts with up to two decimals.');
 const [whole,fraction='']=x.split('.');
 return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}
function day(value){
 if(!/^\d{4}-\d\d-\d\d$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw Error('Check all dates.');
 return value;
}
export function assess({available,payment,floor,start,end,bills,verified}){
 if(!verified)throw Error('Confirm the inputs or leave the case unscored.');
 if(day(start)>day(end)||Date.parse(end)-Date.parse(start)>365*86400000)throw Error('Choose a window of 0–365 days.');
 if(!Array.isArray(bills)||!bills.length||bills.length>100)throw Error('Include 1–100 obligations.');
 const cash=amount(available),pay=amount(payment),buffer=amount(floor);
 if(pay===0)throw Error('Enter a positive payment.');
 const schedule=bills.map(b=>{
  if(day(b.date)<start||b.date>end||!amount(b.usd))throw Error('Each bill needs a positive amount and a date in the window.');
  return {date:b.date,cents:amount(b.usd)};
 }).sort((a,b)=>a.date.localeCompare(b.date));
 let balance=cash-buffer-pay;
 let first=balance<0?start:null;
 for(const item of schedule){
  balance-=item.cents;
  if(balance<0&&!first)first=item.date;
 }
 return {call:first?'short':'covered',first,balance,limit:Math.max(0,balance+pay),before:balance+pay};
}
export function summarize(cases){
 const stats={total:cases.length,scored:0,unsafe:0,baselineWrong:0,guardWrong:0,falseClear:0,falseAlarm:0,improved:0,worse:0,changed:0};
 for(const c of cases){
  if(!['covered','short'].includes(c.label)||!['covered','short'].includes(c.guard)||!['covered','short'].includes(c.baseline))continue;
  stats.scored++;
  if(c.label==='short')stats.unsafe++;
  if(c.baseline!==c.label)stats.baselineWrong++;
  if(c.guard!==c.label){
   stats.guardWrong++;
   if(c.guard==='covered')stats.falseClear++;else stats.falseAlarm++;
   if(c.baseline===c.label)stats.worse++;
  }else if(c.baseline!==c.label)stats.improved++;
  if(c.changed==='yes')stats.changed++;
 }
 return stats;
}
