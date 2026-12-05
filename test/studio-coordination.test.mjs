import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = name => JSON.parse(readFileSync(new URL('../'+name, import.meta.url), 'utf8'));
test('studio coordination state and queue are parseable and scoped', () => {
 const state=read('PROJECT_STATE.json'), queue=read('TASK_QUEUE.json');
 assert.equal(state.schemaVersion,'1.0.0');
 assert.equal(state.repository,'thebvilder/treasury-guard');
 assert.equal(queue.schemaVersion,'1.0.0');
 assert.equal(new Set(queue.tasks.map(t=>t.id)).size,queue.tasks.length);
 for(const t of queue.tasks) { assert.match(t.id,/^TG-\d+$/); assert.ok(t.owner && t.status && t.acceptance); }
});
