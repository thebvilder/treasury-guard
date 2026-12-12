import test from 'node:test';
import assert from 'node:assert/strict';
import {timing} from '../src/timing.mjs';
const row=(n,p)=>({day:'2026-01-0'+n,label:'2026-01-0'+(n-1),recordedAt:'2026-01-0'+n+'T12:00:00Z',keys:['asset'],prices:[p]});
test('next mark already existed when watch recorded',()=>{
 assert.equal(timing([row(2,.983),row(3,.95)])[1].late,1);
});
test('require evidence recorded strictly before later source mark',()=>{
 const rows=[row(2,.983),row(3,.99),row(4,.97)];
 assert.equal(timing(rows)[1].unverified,1);
 assert.equal(timing(rows,{'2026-01-02':'2026-01-03T00:00:00Z'})[1].late,1);
 assert.equal(timing(rows,{'2026-01-02':'2026-01-02T12:01:00Z'})[1].onTime,1);
 assert.throws(()=>timing([...rows,rows[0]]));
 assert.equal(timing([rows[0],rows[2]])[1].unresolved,1);
});
