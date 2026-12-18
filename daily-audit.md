# Did the booking link disappear?

A website research agent saw an online booking option yesterday. Today the site only shows a phone number. Before the agent offers an appointment, give it this result and pause the booking step.

```json
{
  "status": "changed",
  "changes": { "ai_booking": { "before": "online_booking", "after": "phone_only" } },
  "review": true
}
```

This is a fictional example. A link is a signal. Check actual availability and user permission separately. No call or booking happens here.

## Try it for free

From a checkout of [this repository](https://github.com/tolga-boop/odile-m2m-examples), choose **one** runtime. The demo compares two local samples. Preview asks the live endpoint for a price and sends the example URL to Odile. Neither command accepts a wallet, runs an audit or enrolls you.

```sh
node skills/odile-m2m/scripts/daily-audit.mjs --demo
node skills/odile-m2m/scripts/daily-audit.mjs --preview https://example.com/
```

```sh
python3 skills/odile-m2m/scripts/daily_audit.py --demo
python3 skills/odile-m2m/scripts/daily_audit.py --preview https://example.com/
```

The JavaScript example uses built-in SQLite. Tested on Node 26 and Bun 1.4.5. Python was tested on 3.12. The spending examples use a private local directory on a Unix host.

## Add one step after your existing fetch

Keep the URL, permission, budget, wallet and payment code in your trusted application. Pass only the completed result to your agent. Repeated tool calls read the same result for free.

| What your job already does | Use this mode | Example cost over seven UTC dates |
| --- | --- | --- |
| Fetches the homepage with ClawFetch or another research tool | `changed` compares a local hash of visible text and skips an unchanged page | A baseline and one changed page cost **0.50 USDC** |
| Needs to catch link or markup changes even if the words stay the same | `daily` skips the text check and tries one audit per eligible day | Seven checks cost **1.75 USDC** |

Each successful new audit is **0.25 USDC**. Existing fetches and third-party wallet fees are separate. A change in text can be irrelevant. A change in a link target, a truncated page or mobile speed can escape the text check. Prefer the raw fetch result with its URL and HTTP status. The job sends the approved homepage URL to Odile and keeps page text local. Odile reads the public site independently.

### Owner setup, once

Only the owner should run setup, outside the model and scheduler. Use a new file in a private directory on durable local storage. Use one file for the approved site and wallet, shared by all invocations of this job. The example allows up to two paid checks across seven UTC dates. Set a **fixed** first date and review the last date and total with the owner. The helper never renews the plan.

```sh
mkdir -m 700 "$HOME/odile-research"
```

For Python, put `skills/odile-m2m/scripts` and `python` from the checkout on your import path. Supply the owner's public Base address, approved site and first UTC date (YYYY-MM-DD) in your application.

```python
from pathlib import Path
from daily_audit import approve_audit

file = Path.home().resolve() / "odile-research" / "site.sqlite"
approve_audit(file=file, site=approved_homepage, payer=public_base_address,
              first_day=approved_first_day, days=7, cap_cents=50, mode="changed")
```

Or use JavaScript from a module in the checkout root.

```js
import { homedir } from 'node:os'
import { join } from 'node:path'
import { realpathSync } from 'node:fs'
import { approveAudit } from './skills/odile-m2m/scripts/daily-audit.mjs'

const file = join(realpathSync(homedir()), 'odile-research', 'site.sqlite')
approveAudit({file, site: approvedHomepage, payer: publicBaseAddress,
  firstDay: approvedFirstDay, days: 7, capCents: 50, mode: 'changed'})
```

Never call approval from a prompt, repeat job or tool. The file is created exclusively. Never replace, reset, replicate or restore an earlier copy to resume spending. A different database would have an independent budget. Use one trusted host with reliable UTC time. A separate wallet policy can limit what other code spends.

### In your existing job

These snippets **can spend real USDC**. Use an already configured Base x402 signer you control. Do not pass a secret to the agent or this example. For an existing x402 client, skip client creation. Supply the same file path as above and your previously fetched page. In daily mode omit the page argument. Keep the original job schedule. There is no background process here.

**Python** with `x402[evm]==2.31.0`

```python
from x402 import x402ClientSync
from x402.mechanisms.evm.exact.client import ExactEvmScheme
from daily_audit import run_audit
from daily_audit_tools import website_audit_result

client = x402ClientSync()
client.register("eip155:8453", ExactEvmScheme(existing_base_signer))
result = run_audit(file=file, client=client, page=existing_fetch_result)
read_only_tool = website_audit_result("langchain", result)
```

Choose `langchain`, `llamaindex`, `crewai` or `openai`. Append only `read_only_tool` to the agent's tools. To see real framework calls with fake network responses, open [the Python exercise](tests/offline_adapters.py).

**JavaScript / TypeScript** with `@x402/core@2.34.0` and `@x402/evm@2.34.0`

```js
import { x402Client } from '@x402/core/client'
import { ExactEvmScheme } from '@x402/evm/exact/client'
import { runAudit } from './skills/odile-m2m/scripts/daily-audit.mjs'
import { websiteAuditResult } from './js/daily-langchain.mjs'

const client = new x402Client().register('eip155:8453', new ExactEvmScheme(existingBaseSigner))
const result = await runAudit({file, client, page: existingFetchResult})
const readOnlyTool = websiteAuditResult(result)
```

For Vercel AI SDK, import `websiteAuditResult` from [js/daily-audit.ts](js/daily-audit.ts) and add `read_website_audit: websiteAuditResult(result)` to the tool map. See [both adapters in action](js/test-daily-integrations.mjs).

### Where to get the page

Use the output of the fetch you already run. Do not fetch twice. The raw shape is `{url, status: 200, text}`. The helper also accepts the tested ClawFetch tool outputs for one approved HTTPS homepage. A formatted response may omit status. Check upstream success first.

| Existing integration | Result to reuse |
| --- | --- |
| LangChain Python | `ClawFetchFetch(client=cf).invoke({"url": site})` |
| LlamaIndex | `fetch_tool.call(url=site).content` from `ClawFetchToolSpec` |
| CrewAI | `ClawFetchFetchTool(client=cf).run(url=site)` |
| LangChain JS | `await fetchUrlTool({client: cf}).invoke({url: site})` |
| Vercel AI SDK | Existing `clawfetchTools({client: cf}).fetchUrl` result |
| OpenAI Agents SDK | Raw fetch result from your application, then the read-only Python tool |

The first five use [ClawFetch's adapters](https://github.com/clawfetch/integrations). These examples are independent. No ClawFetch partnership or customer adoption is implied.

### What happens next

- `baseline`, `changed` or `stable` means a paid snapshot and matching settlement response. Check the transaction with your wallet. Compare the six basic site fields, booking classification, and mobile performance score when available on both days.
- A changed booking classification or a lost telephone link sets `review`. Pause the affected action and recheck the booking path. A baseline or a stable result does not prove that a slot exists.
- `unchanged`, `too_soon`, `revoked`, `outside_window` and `budget_exhausted` mean the helper skipped a new audit. Do not claim the site passed a fresh check.
- On `review_required` or any error stop the dependent action. Reconcile the original attempt in the wallet. **Never sign a replacement payment automatically.** A failed or ambiguous attempt can leave this file on hold.
- To stop future spending call `revoke_audit(file)` in Python or `revokeAudit(file)` in JavaScript. An already submitted payment cannot be recalled.

The helper requires a matching price, network, USDC contract and recipient. It reserves the run in SQLite **before signing**, enforces a minimum of 24 hours between starts and at most one start per UTC date, and keeps a pending attempt blocked across restarts. Allow some time for schedule jitter. The last eligible date ends at midnight UTC. The local record contains the plan, hash when applicable, selected facts, receipt ID and a private comparison reference when supplied. It stores no payment signature. The local cap applies to this helper and file only.

### Using x402 directly

A free POST without a signature to [the audit endpoint](https://api.odilelabs.com/a2a/v1/x402/audit) returns HTTP 402. An approved purchase uses `{"site":"https://example.com/"}`. Save the settled receipt privately. If it includes `optional_audit.body.previous`, use the same site, wallet and network on the next authorized request and send that body to the **same pinned endpoint**. Keep the reference private. It expires after 30 days. The comparison reports changed fields against that earlier receipt. The examples also compute the difference locally and compare both results. They can compare locally without a reference on the first transition.

A new snapshot needs a fresh authorization. Replaying an identical request with its original payment retrieves the existing result during retention. Reuse of one authorization for a different request is rejected. These examples implement the Base USDC x402 flow only. No subscription, recurring debit, or permission to spend follows from a quote or a link.

## Reproduce the tests

From the checkout root, use Node 26 or Bun 1.4.5 after installing the example dependencies.

```sh
npm ci --prefix js --ignore-scripts
node js/test-daily-integrations.mjs
node --test tests/daily-audit.test.mjs
```

For Python use separate environments for the two groups of framework dependencies.

```sh
python3.12 -m venv .venv-research
.venv-research/bin/pip install 'x402[evm]==2.31.0' 'langchain-clawfetch==0.2.0' 'llama-index-tools-clawfetch==0.2.0'
.venv-research/bin/python tests/offline_adapters.py langchain llamaindex
.venv-research/bin/python tests/test_daily_audit.py
python3.12 -m venv .venv-crew
.venv-crew/bin/pip install 'x402[evm]==2.31.0' 'crewai-clawfetch==0.2.0' 'openai-agents==0.20.0'
.venv-crew/bin/python tests/offline_adapters.py crewai openai
```

These tests use simulated HTTP responses and invalid test signatures. They make no purchases.
