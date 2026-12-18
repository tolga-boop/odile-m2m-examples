import {tool} from 'ai';
import {z} from 'zod';

// Only pass a completed, sanitized result. Agent retries cannot reach a signer.
export function websiteAuditResult(result: object) {
  const saved = JSON.stringify(result);
  return tool({
    description: 'Read the last website check for this job. No network request or payment. A detected link does not confirm a working booking.',
    inputSchema: z.object({}).strict(),
    execute: async () => JSON.parse(saved) as Record<string, unknown>,
  });
}
