// Reserve policy simulator and deterministic read-only decision packet builder.
// No wallet, signer, network, custody, or transaction capability.
export function parseUsd(input){
 if(typeof input!=='string'||!/^\d{1,10}(?:\.\d{1,2})?$/.test(input.trim()))return null;
 const [whole,frac='']=input.trim().split('.');
 const cents=Number(whole)*100+Number(frac.padEnd(2,'0'));
 return Number.isSafeInteger(cents)&&cents>0&&cents<=100000000000?cents:null;
}
const cents=(n,round)=>Number.isFinite(n)&&n>=0&&n<=1e12?round(Number((n*100).toPrecision(15))):null;
const usd=n=>n===null?null:n/100;
const roundPct=n=>Number.isFinite(n)?Number((n*100).toFixed(1)):null;

const driverCatalog={
 CONCENTRATION:{
  title:'Asset concentration exceeds policy limit',
  reason:'A single crypto holding makes up more than the configured concentration threshold of known total value.',
  action:'Review concentration exposure and diversification boundaries with the finance team.'
 },
 PAYROLL_COVERAGE:{
  title:'Current payroll reserve below target',
  reason:'Known eligible payroll funds are currently below the required payroll coverage minimum.',
  action:'Verify the payroll obligation and available reserves before approving any discretionary spend.'
 },
 PROJECTED_PAYROLL_SHORTFALL:{
  title:'Hypothetical price drop breaches payroll minimum',
  reason:'Current reserves cover payroll today, but the configured hypothetical price drop reduces eligible funds below target (not a forecast).',
  action:'Prepare a contingency reserve plan before payday in case prices decline.'
 },
 UNPRICED_ASSET:{
  title:'Missing or stale asset prices',
  reason:'One or more holdings lack a fresh price and remain explicitly unknown rather than valued at $0.',
  action:'Confirm missing market prices before relying on total portfolio value or concentration ratios.'
 },
 RESERVE_UNPRICED:{
  title:'Eligible payroll reserve price unknown',
  reason:'At least one payroll-eligible asset has a missing or stale price, so coverage cannot be verified.',
  action:'Confirm current prices for all payroll-eligible holdings before approving spending.'
 },
 POOL_DEPTH_EXPOSURE:{
  title:'Large position relative to observed pool reserves',
  reason:'Position size is elevated compared with observed on-chain pool reserves (screening proxy, not an executable quote).',
  action:'Request an executable liquidity assessment before relying on that asset for near-term obligations.'
 }
};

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

export function buildDecisionPacket(scan,targetInput,paymentInput){
 const report=scan?.report??null;
 const demo=scan?.demo===true;
 const plan=reservePlan(report,targetInput,paymentInput);
 const alerts=Array.isArray(scan?.alerts)?scan.alerts:Array.isArray(report?.alerts)?report.alerts:[];
 const briefMap=new Map((scan?.brief?.priorities??[]).map(p=>[p.code,p]));

 const outcomeLabels={
  review:'ELIGIBLE FOR HUMAN REVIEW',
  blocked:'POLICY WOULD BLOCK',
  unknown:'CANNOT VERIFY — FAIL CLOSED',
  invalid:'INVALID INPUT'
 };

 const riskDrivers=alerts.map(a=>{
  const info=driverCatalog[a.code]??{title:a.code,reason:'Deterministic policy threshold triggered.',action:'Review this finding with the treasury owner.'};
  const briefItem=briefMap.get(a.code);
  return {
   code:a.code,
   severity:a.severity??'warning',
   title:info.title,
   reason:briefItem?.explanation??info.reason,
   actionRecommendation:briefItem?.action??info.action,
   metric:Number.isFinite(a.coverage)?{type:'coveragePct',value:roundPct(a.coverage)}:Number.isFinite(a.weight)?{type:'weightPct',value:roundPct(a.weight)}:Number.isFinite(a.ratio)?{type:'positionToPoolPct',value:roundPct(a.ratio)}:null
  };
 });

 if(plan.decision==='blocked'){
  riskDrivers.unshift({
   code:'PROPOSED_EXPENSE_BREACH',
   severity:'critical',
   title:'Proposed expense breaches payroll reserve minimum',
   reason:plan.reason,
   actionRecommendation:plan.headroom>0?`Reduce the proposed expense to $${plan.headroom.toLocaleString('en-US',{maximumFractionDigits:2})} or less, or wait until payroll reserves are replenished.`:'Hold discretionary spending from the payroll fund until eligible reserves exceed the payroll target.',
   metric:Number.isFinite(plan.postGap)&&plan.postGap>0?{type:'projectedShortfallUsd',value:plan.postGap}:null
  });
 }else if(plan.decision==='unknown'){
  riskDrivers.unshift({
   code:'UNVERIFIED_RESERVE_FAIL_CLOSED',
   severity:'warning',
   title:'Spending check failed closed due to unpriced reserves',
   reason:plan.reason,
   actionRecommendation:'Confirm fresh prices for all payroll-eligible assets before reviewing any expense.',
   metric:null
  });
 }

 const nextSteps=[];
 if(plan.decision==='review'){
  nextSteps.push('Confirm the counterparty, invoice amount, and payment timing with the finance owner.');
  nextSteps.push('Verify current live wallet balances and market prices before authorizing any external transfer.');
 }else if(plan.decision==='blocked'){
  if(Number.isFinite(plan.headroom)&&plan.headroom>0)nextSteps.push(`Consider a reduced amount within the $${plan.headroom.toLocaleString('en-US',{maximumFractionDigits:2})} reserve headroom, or fund from non-payroll reserves after human review.`);
  else nextSteps.push('Defer non-essential disbursements from the payroll fund until eligible reserves cover the full payroll target.');
 }else if(plan.decision==='unknown'){
  nextSteps.push('Do not approve spending until missing or stale asset prices are independently confirmed.');
 }else{
  nextSteps.push('Enter valid positive USD amounts (up to two decimals) to generate a complete decision packet.');
 }
 for(const d of riskDrivers){
  if(nextSteps.length>=4)break;
  if(d.actionRecommendation&&!nextSteps.includes(d.actionRecommendation))nextSteps.push(d.actionRecommendation);
 }

 const eligibleAssets=(report?.positions??[])
  .filter(p=>p.payrollEligible===true)
  .map(p=>({
   id:p.id,
   symbol:p.symbol??p.id,
   units:Number.isFinite(p.units)?p.units:null,
   availableUnits:Number.isFinite(p.availableUnits)?p.availableUnits:null,
   priceUsd:Number.isFinite(p.priceUsd)?p.priceUsd:null,
   priceStatus:p.priceStatus??(p.priceUsd===null||p.priceUsd===undefined?'unpriced':demo?'simulated':'fresh'),
   priceUpdatedAt:p.priceUpdatedAt??null,
   shockPct:roundPct(p.shock)
  }));

 const reserveKnown=Boolean(report)&&report.reserveIncomplete!==true&&Number.isFinite(report.reserve);
 const postExpenseCoveragePct=Number.isFinite(plan.remaining)&&Number.isFinite(plan.target)&&plan.target>0&&plan.remaining>=0?roundPct(plan.remaining/plan.target):null;

 return {
  schemaVersion:'1.0.0',
  mode:demo?'simulation':'live',
  provenance:{
   dataMode:demo?'Illustrative simulation (no live market or wallet calls)':'Live read-only observation',
   sources:demo?['Local deterministic risk engine (simulated fixture)']:Array.isArray(report?.sources)&&report.sources.length?report.sources:['Solana RPC','CoinGecko'],
   observedAt:demo?null:(scan?.at??report?.observedAt??null),
   prioritizationSource:scan?.brief?.source??'deterministic rules'
  },
  treasurySnapshot:{
   eligibleReserveUsd:reserveKnown?report.reserve:null,
   stressedReserveUsd:reserveKnown&&Number.isFinite(report.stressedReserve)?report.stressedReserve:null,
   payrollCoveragePct:roundPct(report?.coverage),
   stressedCoveragePct:roundPct(report?.stressedCoverage),
   incompleteValuation:report?.incomplete===true,
   reserveIncomplete:report?.reserveIncomplete===true
  },
  assumptions:{
   pricing:report?.reserveIncomplete||report?.incomplete
    ?'One or more assets have missing or stale prices and remain explicitly unknown (never valued at $0).'
    :demo
     ?'Fixed illustrative prices; scenario shocks are hypothetical examples, not forecasts.'
     :'Fresh CoinGecko USD prices at observation time; stale or missing prices remain unknown.',
   liquidity:scan?.liquidity?.note??report?.liquidityNote??'Observed pool reserves are a screening proxy, not an executable quote or guaranteed exit liquidity.',
   eligibleAssets
  },
  proposedExpense:{
   decision:plan.decision,
   outcomeLabel:outcomeLabels[plan.decision]??'REVIEW REQUIRED',
   reason:plan.reason,
   targetReserveUsd:plan.target??null,
   paymentUsd:plan.payment??null,
   headroomUsd:plan.headroom??null,
   remainingReserveUsd:plan.remaining??null,
   postExpenseCoveragePct,
   shortfallUsd:plan.postGap??plan.gap??null
  },
  riskDrivers,
  recommendedNextSteps:nextSteps,
  humanApprovalBoundary:{
   humanApprovalRequired:true,
   executionCapability:'none',
   statement:'Read-only decision packet. Treasury Guard cannot sign transactions, lock wallets, execute trades, or move funds. Human review and external authorization are required for any treasury action.'
  }
 };
}
