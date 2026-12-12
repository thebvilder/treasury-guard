import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {replayProof} from '../src/proof.mjs';
const records=JSON.parse(readFileSync(new URL('../research/proof.json',import.meta.url)));
test('archived Solana / CoinGecko replay opens once, rejects stale or reordered data',async()=>{
 const rows=await replayProof(records);
 assert.deepEqual(rows.map(r=>r.events),[1,0]);
 assert.equal(rows[0].value.toFixed(2),'583.68');
 await assert.rejects(replayProof([...records].reverse()));
 await assert.rejects(replayProof([{...records[0],updated:0}]));
});
