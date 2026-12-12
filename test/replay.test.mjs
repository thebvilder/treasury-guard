import test from 'node:test';
import assert from 'node:assert/strict';
import {screenNative,replayCoverage} from '../src/replay.mjs';
const policy={payrollUsd:100,maxConcentration:1,minPayrollCoverage:1};
const day=(i,priceUsd)=>({time:i*86400,assets:[{id:'reserve',units:1,priceUsd,shock:0.2,payrollEligible:true}]});
test('warnings use only the current snapshot, outcomes use later observations',()=>{
  const rows=[day(1,110),day(2,105),day(3,90)];
  const r=replayCoverage(rows,policy,2);
  assert.deepEqual(r.timeline[0],replayCoverage(rows.slice(0,1),policy).timeline[0]);
  assert.deepEqual(r.episodes,[{start:86400,outcome:'breach',leadDays:2}]);
  assert.equal(replayCoverage([day(1,110),day(2,150)],policy,1).episodes[0].outcome,'no breach within horizon');
});
test('missing days, missing prices and short windows stay unresolved',()=>{
  for (const tail of [[],[day(3,90)],[day(2,null),day(3,90)]])
    assert.equal(replayCoverage([day(1,110),...tail],policy).episodes[0].outcome,'unresolved');
  assert.throws(()=>replayCoverage([day(1,90),day(1,110)],policy));
});
test('native balance screen requires both thresholds and rejects duplicates',()=>{
  const wallet='1'.repeat(32);
  const events=[3e9,3e9+1,4e9,5e9].map((after,i)=>({before:4e9,after,time:i,slot:i,signature:String(i)}));
  events.push({...events[0],signature:'small',before:5e8,after:0});
  assert.equal(screenNative([{wallet,events}]).flags.length,1);
  assert.throws(()=>screenNative([{wallet,events:[...events,events[0]]}]));
});
test('empty snapshots cannot establish a breach',()=>{
  const result=replayCoverage([day(1,110),{time:172800,assets:[]}],policy);
  assert.equal(result.timeline[1].state,'unknown');
  assert.equal(result.episodes[0].outcome,'unresolved');
});

import {readFileSync} from 'node:fs';
const fixture=name=>JSON.parse(readFileSync(new URL('../research/'+name+'.json',import.meta.url)));
test('archived wallet data reconciles to finalized sample balances',()=>{
  const history=fixture('native');
  assert.equal(screenNative(history).wallets,50);
  assert.equal(new Set(history.map(r=>r.realm)).size,50);
  for (const {slot,lamports,events} of history) {
    assert.ok(events.length>0 && events.length<=3);
    assert.equal(events[0].after,lamports);
    assert.ok(events[0].slot<=slot);
    for (let i=1;i<events.length;i++){
      assert.ok(events[i].slot<=events[i-1].slot);
      assert.equal(events[i].after,events[i-1].before);
    }
  }
  const first=fixture('first-funding');
  const example=history.find(r=>r.wallet===first.wallet);
  assert.equal(first.after,example.events.at(-1).before);
  assert.equal(example.events[0].before-example.events[0].after,5e9);
  assert.equal(example.events[1].after-example.events[1].before,6e9);
});
test('2023 USDC stress is persistent even without a breach',()=>{
  const rows=Object.entries(fixture('usdc-2023')).map(([date,priceUsd])=>({
    time:Date.parse(date)/1000,assets:[{id:'USDC',units:10500,priceUsd,payrollEligible:true,shock:0.15}]
  }));
  const {timeline,episodes}=replayCoverage(rows,{...policy,payrollUsd:10000});
  assert.equal(timeline.length,365);
  assert.ok(timeline.every(t=>t.state==='warning'));
  assert.equal(episodes.filter(e=>e.outcome==='no breach within horizon').length,12);
});
