// Anonymous smoke only: target and identity cannot be supplied by the environment.
import { randomUUID } from 'node:crypto';
export const BASE = 'https://api.odilelabs.com/a2a/v1/b/demo-club';

export function summarize(response, example, skill, live) {
  if (response.error) throw new Error('A2A JSON-RPC error; stop, do not retry writes');
  const task = response.result.task;
  if (task.status.state !== 'TASK_STATE_COMPLETED') throw new Error(`Task did not complete: ${task.status.state}`);
  const data = task.artifacts?.flatMap(a => a.parts).find(p => p.data)?.data;
  if (!['verified', 'unverified'].includes(data?.callback_check)) throw new Error('Missing callback_check');
  return { example, mode: live ? 'live' : 'dry', skill, task_id: task.id,
    state: task.status.state, callback_check: data.callback_check,
    booked: data.booked ?? null, booking_id: data.booking_id ?? null,
    when: data.when ?? null, slot_count: data.slots?.length ?? 0 };
}

export async function run(example, live = false, skill = 'check_availability') {
  if (!['take_message', 'check_availability'].includes(skill)) throw new Error('Unsupported demo skill');
  if (!live) return summarize({ result: { task: { id: `dry-${example}`,
    status: { state: 'TASK_STATE_COMPLETED' }, artifacts: [{ parts: [{ data: { callback_check: 'unverified' } }] }] } } }, example, skill, false);
  const cardResponse = await fetch(`${BASE}/agent-card.json`, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!cardResponse.ok) throw new Error(`Card HTTP ${cardResponse.status}`);
  const card = await cardResponse.json();
  if (card.name !== 'Demo Bay Club on Odile Direct' || !card.supportedInterfaces?.some(i => i.url === BASE) ||
      !card.skills?.some(s => s.id === skill)) throw new Error('Fictional demo card changed; stop before sending');
  const data = skill === 'check_availability' ? { skill } : { skill, caller_name: 'Fictional Demo Guest',
    callback_number: '+12025550123', need: 'Fictional demo only: automated assistant testing dining requests.' };
  const response = await fetch(BASE, { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'SendMessage', params: { message: {
      messageId: `m2m-examples-${example}-${randomUUID()}`, role: 'ROLE_USER',
      parts: [{ data, mediaType: 'application/json' }] } } }), signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Task HTTP ${response.status}; stop, do not retry writes`);
  return summarize(await response.json(), example, skill, true);
}
