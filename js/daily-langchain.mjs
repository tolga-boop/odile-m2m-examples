import { tool } from '@langchain/core/tools';
import { z } from 'zod';

export function websiteAuditResult(result) {
  const saved = JSON.stringify(result);
  return tool(async () => saved, {
    name: 'read_website_audit',
    description: 'Read this job’s website comparison for free. It does not prove a booking works.',
    schema: z.object({}).strict(),
  });
}
