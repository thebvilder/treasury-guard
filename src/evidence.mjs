// One alert per seven-day window. Never consult future prices to open a warning.
export function benchmark(data,index,threshold=null,horizon=7){
 const days=Object.keys(data).sort();
 const series=[];
 for(let t=Date.parse(days[0]);t<=Date.parse(days.at(-1));t+=86400000){
  const date=new Date(t).toISOString().slice(0,10);
  const price=data[date]?.[index];
  series.push({date,price:Number.isFinite(price)&&price>0?price:null});
 }
 let pending=null,previous=null;
 const signals=[],events=[];
 for(const [i,{date,price}] of series.entries()){
  if(price===null){pending=null;previous=null;continue;}
  if(previous!==null&&previous>=.98&&price<.98){
   const lead=pending?i-pending.i:null;
   const reason=lead?'warned':previous>=.995?'Skipped warning band':series[i-2]?.price==null?'Previous data gap':'Already in warning band';
   events.push({date,price,lead,previous,reason});
   if(pending)pending.outcome='hit';
   pending=null;
  }
  if(pending&&i-pending.i>=horizon){pending.outcome='expired';pending=null;}
  const trigger=threshold===null?previous!==null&&previous>=.995&&price<.995:price<threshold;
  if(!pending&&trigger&&price>=.98){
   pending={date,i,price,outcome:'unknown'};
   signals.push(pending);
  }
  previous=price;
 }
 return {marks:series.filter(r=>r.price!==null).length,signals,events};
}
export function reconcile(rows,result){
 const slot=result?.context?.slot;
 if(!Number.isSafeInteger(slot)||result.value?.length!==rows.length)throw Error('Invalid batch');
 const balances=rows.map((row,i)=>{
  const a=result.value[i];
  if(slot<=row.slot||!Number.isSafeInteger(a?.lamports)||a.lamports<0||a.owner!=='1'.repeat(32))throw Error('Unverified account');
  return a.lamports;
 });
 return {slot,balances,changed:balances.filter((n,i)=>n!==rows[i].lamports).length};
}
