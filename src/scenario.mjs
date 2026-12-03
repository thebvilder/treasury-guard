import {evaluate} from './risk.mjs';
import {monitorOnce} from './monitor.mjs';
const policy={payrollUsd:10000,maxConcentration:.6,minPayrollCoverage:1};
const assets=[{id:'native-sol',symbol:'SOL',units:100,priceUsd:150,shock:.25,payrollEligible:false},{id:'usd-coin',symbol:'USDC',units:11000,priceUsd:1,shock:.05,payrollEligible:true}];
export async function scenarioStep(step=0,previous=null){
 if(![0,1,2].includes(step))throw Error('Invalid scenario step');
 const scenarioAssets=assets.map(a=>a.id==='usd-coin'?{...a,shock:step===0?.05:.15,priceUsd:step===2?.83:1}:a);
 const scan=await monitorOnce({wallet:'simulated',policy,previous,scanner:async()=>evaluate(scenarioAssets,policy),liquidity:async()=>({results:[],alerts:[]})});
 return {...scan,demo:true,step,history:[...(previous?.history??[]),...scan.events]};
}
