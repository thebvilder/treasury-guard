import {evaluate} from './risk.mjs';
import {monitorOnce} from './monitor.mjs';
import {demoAssets,demoPolicy as policy} from './demo-data.mjs';
export async function scenarioStep(step=0,previous=null){
 if(![0,1,2].includes(step))throw Error('Invalid scenario step');
 const scenarioAssets=demoAssets(step);
 const scan=await monitorOnce({wallet:'simulated',policy,previous,scanner:async()=>evaluate(scenarioAssets,policy),liquidity:async()=>({results:[],alerts:[]})});
 return {...scan,demo:true,step,history:[...(previous?.history??[]),...scan.events]};
}
