// Reserve policy simulator. No wallet, signer, network, or transaction capability.
export function parseUsd(input){
 if(typeof input!=='string'||!/^\d{1,10}(?:\.\d{1,2})?$/.test(input.trim()))return null;
 const [whole,frac='']=input.trim().split('.');
 const cents=Number(whole)*100+Number(frac.padEnd(2,'0'));
 return Number.isSafeInteger(cents)&&cents>0&&cents<=100000000000?cents:null;
}
const cents=(n,round)=>Number.isFinite(n)&&n>=0&&n<=1e12?round(n*100):null;
const usd=n=>n===null?null:n/100;
export function reservePlan(report,targetInput,paymentInput){
 const target=parseUsd(targetInput),payment=parseUsd(paymentInput);
 const available=report?.reserveIncomplete?null:cents(report?.reserve,Math.floor);
 if(target===null||payment===null)return {decision:'invalid',reason:'Enter positive dollar amounts with up to two decimals.'};
 if(available===null)return {decision:'unknown',reason:'Payroll funds cannot be verified. Do not approve spending until prices are confirmed.',target:usd(target)};
 const protectedAmount=Math.min(available,target),headroom=Math.max(available-target,0),gap=Math.max(target-available,0);
 // Subtract the proposed payment from the eligible reserve only, never assume other assets can be sold.
 const remaining=available-payment;
 const result={target:usd(target),available:usd(available),designated:usd(protectedAmount),headroom:usd(headroom),gap:usd(gap),payment:usd(payment),remaining:usd(remaining),postGap:usd(Math.max(target-remaining,0))};
 if(payment>available)return {...result,decision:'blocked',reason:'The proposed payment exceeds the known payroll funds.'};
 if(payment>headroom)return {...result,decision:'blocked',reason:'This payment would leave less than the required payroll reserve.'};
 return {...result,decision:'review',reason:'The proposed payment leaves the required payroll reserve intact. Human approval is still required.'};
}
