import test from 'node:test';
import assert from 'node:assert/strict';
import { run, summarize } from '../demo.mjs';

test('dry mode never fetches', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('network'); };
  try { assert.equal((await run('test')).mode, 'dry'); }
  finally { globalThis.fetch = original; }
});

test('changed card stops before task', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return { ok: true, json: async () => ({ name: 'Real Shop' }) }; };
  try {
    await assert.rejects(run('test', true), /demo card changed/);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = original; }
});

test('errors and missing callback are not success', () => {
  assert.throws(() => summarize({ error: { code: -1 } }, 'test', 'take_message', true));
  for (const state of ['TASK_STATE_INPUT_REQUIRED', 'TASK_STATE_REJECTED', 'TASK_STATE_FAILED']) {
    assert.throws(() => summarize({ result: { task: { status: { state } } } }, 'test', 'take_message', true));
  }
  assert.throws(() => summarize({ result: { task: { id: 'x', status: { state: 'TASK_STATE_COMPLETED' }, artifacts: [] } } }, 'test', 'take_message', true));
});

test('summary removes signed slots and status URLs', () => {
  const response = { result: { task: { id: 'x', status: { state: 'TASK_STATE_COMPLETED' },
    artifacts: [{ parts: [{ data: { callback_check: 'unverified', slots: [{ slot: 'SECRET' }], status_url: 'SECRET' } }] }] } } };
  assert(!JSON.stringify(summarize(response, 'test', 'check_availability', true)).includes('SECRET'));
});
