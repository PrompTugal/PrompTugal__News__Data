// Test: a source past its time limit makes no more requests, records one time-limit read, and is marked timedOut.
import assert from 'node:assert'
import { Run } from './lib.mjs'
const run = new Run('t', { schedule: { max_seconds: 0 }, owner: 'x', terms: { summary: '' } })
const a = await run.get('first', 'https://example.invalid/a'), b = await run.get('second', 'https://example.invalid/b')
assert.equal(a.ok, false); assert.equal(a.status, 'time-limit'); assert.equal(b.status, 'time-limit')
assert.equal(run.timedOut, true); assert.equal(run.reads.length, 1); assert.equal(run.reads[0].status, 'time-limit')
const ok = new Run('t2', { schedule: {}, owner: 'x', terms: { summary: '' } }); assert.equal(ok.timedOut, false); assert.ok(ok.deadline > Date.now() + 299000)
console.log('OK time-limit (3 checks)')
