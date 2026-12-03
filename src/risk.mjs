// Pure deterministic calculations; no network, custody or transaction signing.
function number(value, name, max = Number.MAX_VALUE) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max)
    throw new TypeError('Invalid '+name);
  return value;
}
export function evaluate(assets, policy) {
  const payroll = number(policy.payrollUsd, 'payroll');
  const limit = number(policy.maxConcentration, 'concentration limit', 1);
  const minimum = number(policy.minPayrollCoverage, 'minimum coverage');
  const ids = new Set();
  let incomplete = false;
  const positions = assets.map(a => {
    if (!a.id || ids.has(a.id)) throw new TypeError('Missing or duplicate asset id');
    ids.add(a.id);
    const units = number(a.units, 'units');
    const availableUnits = number(a.availableUnits ?? units,'available units',units);
    const priced = a.priceUsd !== null && a.priceUsd !== undefined;
    if (!priced && units > 0) incomplete = true;
    const price = priced ? number(a.priceUsd, 'price') : null;
    const shock = number(a.shock, 'scenario shock', 1);
    const value = price === null ? null : number(units * price, 'position value');
    return {...a, availableUnits, reserveValue:price===null?null:availableUnits*price, value, stressedValue: value === null ? null : value * (1-shock)};
  });
  const total = number(positions.reduce((s,p)=>s+(p.value ?? 0),0),'total');
  const stressed = number(positions.reduce((s,p)=>s+(p.stressedValue ?? 0),0),'stressed total');
  const reserve = positions.filter(p=>p.payrollEligible===true).reduce((s,p)=>s+(p.reserveValue??0),0);
  const stressedReserve = positions.filter(p=>p.payrollEligible===true).reduce((s,p)=>s+(p.reserveValue??0)*(1-p.shock),0);
  const alerts = [];
  if (incomplete) alerts.push({code:'UNPRICED_ASSET', severity:'warning', message:'Valuation incomplete; concentration cannot be reliably determined.'});
  for (const p of positions) {
    p.weight = !incomplete && total>0 && p.value!==null ? p.value/total : null;
    if (p.weight !== null && p.weight > limit) alerts.push({code:'CONCENTRATION',severity:'warning',asset:p.id,weight:p.weight});
  }
  const reserveIncomplete=positions.some(p=>p.payrollEligible===true&&p.availableUnits>0&&p.reserveValue===null);
  const coverage = payroll && !reserveIncomplete ? reserve/payroll : null;
  const stressedCoverage = payroll && !reserveIncomplete ? stressedReserve/payroll : null;
  if(reserveIncomplete) alerts.push({code:'RESERVE_UNPRICED',severity:'warning',message:'Coverage cannot be verified until eligible reserves are priced.'});
  if (coverage !== null && coverage < minimum) alerts.push({code:'PAYROLL_COVERAGE',severity:'critical',coverage});
  else if (stressedCoverage !== null && stressedCoverage < minimum) alerts.push({code:'PROJECTED_PAYROLL_SHORTFALL',severity:'warning',coverage:stressedCoverage});
  return {positions,total,stressed,scenarioLoss:total-stressed,reserve,stressedReserve,coverage,stressedCoverage,incomplete,reserveIncomplete,alerts};
}
