// Official SDK transport + discovery + tool invocation; no model or key is used.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { BASE, summarize } from '../demo.mjs';

const flags = process.argv.slice(2);
if (flags.length > 1 || flags.some(flag => !['--dry', '--live'].includes(flag))) {
  throw new Error('Use --dry (default) or --live');
}
const live = flags.includes('--live');
const client = new Client({ name: 'odile-m2m-examples', version: '1.0.0' });
let server: McpServer | undefined;

try {
  if (live) {
    const response = await fetch(`${BASE}/agent-card.json`, { signal: AbortSignal.timeout(30000), redirect: 'error' });
    if (!response.ok) throw new Error(`Card HTTP ${response.status}`);
    const card = await response.json();
    assert.equal(card.name, 'Demo Bay Club on Odile Direct', 'Fictional demo card changed');
    assert(card.supportedInterfaces?.some((i: { url: string }) => i.url === BASE));
    assert(card.skills?.some((s: { id: string }) => s.id === 'check_availability'));
    await client.connect(new StreamableHTTPClientTransport(new URL('https://odilelabs.com/mcp'), {
      fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }),
    }));
  } else {
    // Dry mode exercises the real SDK protocol over an in-memory client/server pair.
    server = new McpServer({ name: 'fictional-demo-fixture', version: '1.0.0' });
    server.registerTool('send_to_business', {
      description: 'Local fictional demo availability fixture',
      inputSchema: {
        biz: z.literal('demo-club'), skill: z.literal('check_availability'),
        data: z.object({}), message_id: z.string(), target: z.literal('line'),
      },
    }, async () => ({ content: [{ type: 'text', text: JSON.stringify({ task: {
      id: 'dry-mcp', status: { state: 'TASK_STATE_COMPLETED' },
      artifacts: [{ parts: [{ data: { callback_check: 'unverified', slots: [] } }] }],
    } }) }] }));
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
  }
  const { tools } = await client.listTools();
  const send = tools.find(t => t.name === 'send_to_business');
  assert(send, 'MCP server does not advertise send_to_business');
  for (const field of ['biz', 'skill', 'data']) {
    assert(send.inputSchema.required?.includes(field), `MCP schema changed: ${field}`);
  }
  const result = await client.callTool({ name: send.name, arguments: {
    biz: 'demo-club', target: 'line', skill: 'check_availability', data: {},
    message_id: `m2m-examples-mcp-${randomUUID()}`,
  } });
  assert(!result.isError, 'MCP tool failed; stop, do not retry writes');
  const content = result.content as { type: string; text?: string }[];
  const text = content.find(part => part.type === 'text')?.text;
  assert(text, 'MCP tool returned no JSON text');
  const parsed = JSON.parse(text);
  const task = parsed.task ?? parsed.result?.task ?? parsed;
  console.log(JSON.stringify(summarize({ result: { task } }, 'mcp', 'check_availability', live)));
} finally {
  await client.close();
  if (server) await server.close();
}
