import test from 'node:test';
import assert from 'node:assert/strict';
import {compare,replay} from '../src/decisions.mjs';
import {digest,dispatch} from '../src/dispatch.mjs';
import {instantDemo} from '../src/demo-data.mjs';
test('payment moves shortfall forward and provider stress compounds',()=>{
 const scan=instantDemo(0);
 const r=compare(scan.report,10000,14,30,2000,50);
 assert.equal(r.usdc,11000);
 assert.equal(r.before.base.day,44);
 assert.equal(r.after.base.gap,1000);
 assert.equal(r.disruption.stress.gap,6775);
 assert.equal(compare({...scan.report,reserveIncomplete:true},1,1,1,0,0),null);
 assert.equal(compare(scan.report,1,1,1,0,101),null);
});
test('crisis marks first breach and recovery',()=>{
 const r=replay({'03':1,'01':1,'02':0.96},10300,10000);
 assert.equal(r.first.day,'02');assert.equal(r.recovery.day,'03');
});
test('opt-in, minimal alerts, independent provider failure and quiet period',async()=>{
 const scan={...instantDemo(0),at:'2026-12-12',wallet:'SECRET'};
 scan.report.dailyBrief=digest(scan,{payrollUsd:10000});
 const env={TG_SLACK_URL:'https://hooks.slack.com/services/test',TG_BOT_TOKEN:'test',TG_CHAT_ID:'123',TG_RESEND_KEY:'key',TG_FROM:'a',TG_TO:'b'};
 let calls=[];
 const send=async(url,opts)=>{calls.push(opts.body);return {ok:!url.includes('slack'),json:async()=>({ok:true})}};
 await dispatch(scan,env,send);assert.equal(calls.length,0);
 env.TG_SEND_ENABLED='true';
 assert.deepEqual((await dispatch(scan,env,send)).map(r=>r.ok),[false,true,true]);
 assert.ok(calls.every(c=>!c.includes('SECRET')));
 delete scan.report.dailyBrief;scan.events=[];
 await dispatch(scan,env,send);assert.equal(calls.length,3);
});
