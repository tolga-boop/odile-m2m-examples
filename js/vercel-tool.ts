// Invoke the framework tool directly, without a model or API key.
import { tool } from 'ai';
import { z } from 'zod';
import { run } from '../demo.mjs';

const flags = process.argv.slice(2);
if (flags.length > 1 || flags.some(flag => !['--dry', '--live'].includes(flag))) {
  throw new Error('Use --dry (default) or --live');
}

const checkDemoAvailability = tool({
  description: "Check availability at Odile's fictional demo club using free sends only.",
  inputSchema: z.object({ live: z.boolean().default(false) }),
  execute: async ({ live }) => run('vercel-ai-sdk', live, 'check_availability'),
});

const result = await checkDemoAvailability.execute!(
  { live: flags.includes('--live') },
  { toolCallId: 'demo-smoke', messages: [], context: {} },
);
console.log(JSON.stringify(result));
