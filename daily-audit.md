# Did the booking link disappear?

A trusted buyer host with AgentCash 0.17.1 or a Base signer can call `startDailyAudit` for two preapproved 5¢ checks at least 24 hours apart. The host must stay running or resume with the same approval file. No renewal.

Set `ODILE_AUDIT_PRICE_USDC=0.05` before starting Node. Use the owner setup below once with mode `daily`, unitPrice `'0.05'`, capCents 10, a window covering both checks and a Base client (default direct HTTP or `odile-mcp`). Never create approval in a scheduled task.

```js
import {startDailyAudit} from './skills/odile-m2m/scripts/daily-audit.mjs';
// Supply your existing private approval file, wallet client and local handler.
await startDailyAudit({file, client, signal, onResult: saveReportLocally});
```

For an existing AgentCash 0.17.1 host, use the same 10¢ daily plan with wallet `'agentcash-mcp'` and pass only that connection. The existing wallet needs permission for this specific plan. Keep the approval file between sessions. The separate 25¢ change-triggered example below is incompatible with this runner.

```js
await startDailyAudit({file, agentCash: connectedPeer, signal, onResult: saveReportLocally});
```

Start inside the approved window. The first eligible run signs immediately. Local eligibility checks repeat every 15 minutes. Aborting the signal ends future polling, while an in-flight payment may complete. Revoke the approval to prevent future runs across restarts. Stop for review on errors or ambiguous settlement. A changed quote fails before signing. Never recreate the file to retry.

**Temporary audit price.** Check the live quote first. The standard examples use 0.25 USDC. A 0.05 USDC offer ends when Agent402 confirms standard Base eligibility or on December 26, 2026 at 14:30 UTC, whichever comes first. Router fees may be extra.

For the direct 5¢ quote, set `ODILE_AUDIT_PRICE_USDC=0.05` before starting the example and use a fresh approval file. Include `unitPrice: '0.05'` in JavaScript or `unitPrice='0.05'` in Python when approving. Use a cap of 5 cents for one day. Keep the same environment for each run. A price mismatch stops the job. A new approval is required to switch prices.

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

## Already connected to Odile MCP?

Try this on either the [full](https://odilelabs.com/mcp) or [Direct](https://odilelabs.com/mcp/direct) connection.

> Call audit_website with an empty object. Show me the fictional change and which action to pause. Use the free preview only. Stop before any paid call.

The free preview checks no live site. It works without a wallet. Reconnect if the client cached an older tool list. You can also find the price through the existing service menu.

> Call get_m2m_network with no arguments. Read tools.website_comparison and show the fictional change. Explain which action to pause and what a live check would cost. Stop there. Do not sign a payment or contact the business.

The free response shows a booking link replaced by a phone number. Pause the booking. A changed link cannot confirm availability. On the full connection, `get_agent_services` also includes this example under the Direct service. Both reads leave paid checks off. To use a real result, choose the signal below in your own job.

### OpenClaw

#### Install the skill in your existing workspace

Ask your agent to flag changes in website research before it offers a booking. The [pinned skill](https://github.com/tolga-boop/odile-m2m-examples/tree/3c5dd949337042bb752151b74c80c42d1e4db257) contains the four files in [skills/odile-m2m](skills/odile-m2m) plus the license. Review the files first. This [OpenClaw Git install](https://docs.openclaw.ai/cli/skills) is independent of ClawHub and stays at that revision.

```sh
openclaw skills install git:tolga-boop/odile-m2m-examples@3c5dd949337042bb752151b74c80c42d1e4db257
openclaw skills info odile-m2m --json
```

Look for `eligible: true` and `modelVisible: true`. Start a fresh chat after the Gateway refreshes. If you already have `odile-m2m`, inspect the installed version before changing it.

> Use odile-m2m to run the offline website example only. Tell me what changed and which step to pause. Do not use a network, connect a wallet or schedule anything.

In a clean OpenClaw 2026.12.12 workspace, the installed Python and Node examples both reported a change from online booking to phone only. Pause before promising the slot. The result is fictional. The test used local skill discovery without an authenticated Gateway or model call.

For an existing daily job, the owner can [authorize a site, end date and spending limit](#owner-setup-once) in the host application. A new audit costs 0.25 USDC. Only that host can authorize purchases. Installing the skill leaves payments and scheduling off.

#### Preview the MCP tool separately

If your agent already has Odile Direct, use its existing connection. Otherwise, to expose just the website check, run this in your chosen OpenClaw profile.

```sh
openclaw mcp add odile-audit --url https://odilelabs.com/mcp/direct --transport streamable-http --include audit_website --approval prompt --timeout 18
openclaw mcp probe odile-audit --json
```

Tested with OpenClaw 2026.12.12. Choose Streamable HTTP explicitly. The default connection tried SSE and got a 401 in our test. The [OpenClaw MCP settings](https://docs.openclaw.ai/cli/mcp) persist in your profile. To remove this connection, use `openclaw mcp unset odile-audit`.

The probe should show one tool, `odile-audit__audit_website`. Try it in a new chat.

> Call odile-audit__audit_website with {} once. Show the change and the price. Use only this tool. Do not connect a wallet, spend money or schedule anything.

Look for `paid: false`, a fictional change from online booking to phone only, and a 0.25 USDC quote. This connection does not authorize payments. For unattended checks, the owner sets a site, an expiry and a cap in the [existing job](#owner-setup-once). Keep signing outside the model.

### From website research to a decision

If a job already runs ClawFetch’s [site-audit prompt](https://github.com/clawfetch/clawfetch-mcp), retain the successful source response in the application. A changed booking route can matter before an agent promises a time. A content or SEO report alone cannot establish that a booking is available.

1. Reuse the result your job already obtained. Check the approved URL, upstream status and completeness. The formatted output of `fetch_url` in ClawFetch MCP 0.4.3 drops fields the host needs. Stop if you only have that text, an error page or a blocked response. Never pay to retry a blocked lookup.
2. A host that already has an owner-approved plan can compare booking access. The first eligible check sets a baseline. A later check can report a change. Count both payments when budgeting.
3. Give the agent the safe summary. If `review` is true, pause the promise or booking and use an authorized availability check. Skip the paid audit when the original result is sufficient.

[Run the four-day example on Node or Bun](js/test-direct-audit.mjs) with local fixtures. It feeds ClawFetch’s LangChain result through the host checks and exposes a read-only result. Actual payments in this exercise are zero.

```sh
npm ci --prefix js --ignore-scripts
node js/test-direct-audit.mjs
```

## Mercator

If your Mercator job already reads a business homepage with ClawFetch, reuse that result. Say the business has replaced its booking link with a phone number. An agent about to offer an appointment needs to check whether it can still book online.

### Check the two prices for free

```sh
node js/mercator-preview.mjs
```

This sends one [free quote request](https://mercator.sh/docs#quote-a-plan) for a fixed example. It needs no account or wallet. It never creates a job and discards the quote token.

On 18 December 2026, Mercator quoted $0.001 for [ClawFetch](https://mercator.sh/v1/services/x402-api-clawfetch-ai-e3269933) and $0.25 for [Odile](https://mercator.sh/v1/services/x402-api-odilelabs-com-68fad532), or $0.251 together. The example stops if either price, the order or the quote source changes. Submitting the two steps together can incur both charges even on unchanged days. Use the existing fetch below to avoid that.

### Reuse an existing ClawFetch result

Use this only in a trusted JavaScript host that already runs a Mercator fetch. Bind the response to the original submission and consume it once. Keep the original job ID, submission time, node ID and approved homepage outside the model. Use a successful single-node ClawFetch `POST /fetch` job with inline results. With MCP, select the returned `job` object. Check the original request against your records. Reject redirects, failed responses and stale data.

The [one-time owner setup](#owner-setup-once) must explicitly allow the separate Odile audit in `changed` mode. The example there allows two 25¢ checks over seven days. Its cap covers only Odile. The existing Mercator job has its own budget.

```js
import { pageFromMercator, runAudit } from './skills/odile-m2m/scripts/daily-audit.mjs';

// Call once inside the existing job after receiving a trusted terminal response.
// The host supplies the original request record, approved plan file and Base client.
const page = pageFromMercator(completedJob, {
  jobId: original.jobId,
  nodeId: original.fetchNodeId,
  site: original.homepage,
  submittedAt: original.submittedAtMs,
});
const summary = await runAudit({ file, client, page });
```

`submittedAt` is the time the host sent the original job, in UTC epoch milliseconds. The reader expects a $0.001 Base USDC provider payment and rejects jobs older than 15 minutes, partial results, missing upstream status, blocked pages, unexpected payment details and jobs that already bundled an audit. A completed Mercator job can be stored by the gateway. A page marked cached by ClawFetch is rejected. Stop on errors. Never retry a payment with an uncertain result.

Give the agent only the summary. Keep the job ID, job, page, payment leg and comparison reference private. If `review` is true, pause the action. A valid link alone cannot prove that a slot is available.

**What was tested.** Mercator returned a live quote for the pair. The paid path was tested with local fixtures using the [documented job shape](https://mercator.sh/openapi.json). The gateway's own payment cannot authorize a second charge. The host uses the buyer's existing Odile approval and wallet so later checks can compare results for the same site and payer.

## Claude Code and AgentCash

**In Claude Code** use the installed Odile plugin's `odile-m2m` skill. Try the prompt below after updating the plugin. Version 0.6.0 includes the free offline example. [Install Odile for Claude Code](https://github.com/tolga-boop/odile-claude-plugin#install) if needed.

> Use Odile's offline website comparison demo. Show what changed and which action you would pause. Don't fetch a website, connect a wallet, or pay.

If you already have a [trusted AgentCash MCP client](https://agentcash.dev/docs/tools/fetch) connected to your application, the JavaScript example [can reuse it](#use-an-existing-agentcash-connection). Keep the wallet in the application that runs the job. A cloud session cannot use a wallet that lives only on another machine. A retailer's blocked page is a reason to stop. This audit checks business websites for booking access and related signals. It does not read product prices, check inventory or work around blocked sites.

## AgentSvc Web to Markdown

If your job already runs [AgentSvc Web to Markdown](https://github.com/agentsvc/skills/blob/main/skills/web-to-markdown/SKILL.md) each morning, use its links to decide whether to buy a booking check. The first complete scrape triggers a baseline. Later runs skip the audit unless a booking link with an English label changes destination or a telephone link appears or disappears. Tracking parameters and ordinary text edits are ignored. This cannot confirm appointment availability.

Use a separate approval file in an owner-only directory. For the temporary 5¢ price, set `ODILE_AUDIT_PRICE_USDC=0.05` before starting Node for both setup and scheduled runs. This example limits Odile to two checks in seven days. The existing scraper bills separately. Both calls use the same approved Base payer.

```js
import {approveAudit,runAudit} from './skills/odile-m2m/scripts/daily-audit.mjs';
// Owner setup once, outside the model and scheduler.
approveAudit({file,site:approvedHomepage,payer,mode:'agentsvc',unitPrice:'0.05',
  firstDay:approvedFirstDay,days:7,capCents:10});
```

In your existing job, enable links and synchronous settlement on the scrape you already buy. Keep the client restricted to the approved seller, site and quote. Use the URL with a trailing slash. Do not add a second scrape.

```js
const response = await payFetch('https://agentsvc.io/api/v1/proxy/web-scrape',{
  method:'POST', redirect:'error',
  headers:{'Content-Type':'application/json','X-Payment-Settle':'sync'},
  body:JSON.stringify({url:approvedHomepage,include_links:true,max_chars:60000})
});
if (!response.ok) throw Error('Skip this run');
const result = await runAudit({file,client:approvedBaseClient,page:await response.json()});
console.log(result.status);
```

Pass only the response from the trusted fetch. The script checks the settled response fields, not the blockchain. Missing links, 100 links (possible truncation), stale data, incomplete pages and price changes stop processing. Do not retry a pending payment. Keep the schedule in your existing host. No seller can activate it for you.

Offline test with simulated payments from the repository root

```sh
ODILE_AUDIT_PRICE_USDC=0.05 node --test --test-name-pattern=AgentSvc tests/daily-audit.test.mjs
```

## Agent402 metered chat

Use this tool in a dedicated booking job when a stale link could send a customer to the wrong place. A link is evidence of a booking path. It cannot confirm an open appointment. This is a buyer-side example. Agent402 does not install it for you.

For a two-check trial at the direct 5¢ quote, start Node with `ODILE_AUDIT_PRICE_USDC=0.05`. Use your own existing Base x402 client and a new owner-only database. Chat inference is billed separately by Agent402. The 10¢ cap below covers only Odile. Keep this setup outside the agent and run it once.

```js
import {approveAudit, agent402BookingTool} from './skills/odile-m2m/scripts/daily-audit.mjs';
approveAudit({file, payer, site: approvedHomepage, mode:'agent402-chat',
  unitPrice:'0.05', firstDay: approvedFirstDay, days:7, capCents:10});
```

In the existing scheduled job, use a model that supports tools. Pass only the tool definition to the model. Call the handler only on a fresh response from that job, never on user-supplied JSON.

```js
const {tool,handle}=agent402BookingTool({file,client});
const completion = await meteredChat({model,messages,tools:[tool],stream:false});
const reply = await handle(completion);
if (reply) messages.push(completion.choices[0].message, reply);
```

Here `meteredChat` is your existing payment-aware POST to Agent402's `/v1/metered/chat/completions` returning parsed JSON. No tool call means no audit. One empty-argument call can check only the approved site. An unrelated or parallel request fails closed. The handler returns booking status and phone-link evidence without the wallet or receipt. A repeat needs a new request at least 24 hours later. Stop on review_required. A price change requires a fresh approval. No scheduler or payment mandate is created by this example.

## Agent402 research

Use this when a recurring research job needs to know whether a business still accepts online appointments. A mention in a report cannot prove the booking path still exists. This optional JavaScript integration checks the approved homepage when it appears as a numbered citation in a fresh [Agent402 report](https://github.com/MikeyPetrillo/Agent402/blob/de5ac7090fd26d19c0f3bf5b1bcc6b03bc9c4eeb/src/tools/research-deep-kit.js#L444-L451). It runs in your application. Agent402 has no role in authorizing payments to Odile.

During owner setup use a new private file, the exact HTTPS homepage and mode `agent402` in the existing `approveAudit` example. For a two-check pilot choose seven days and `capCents: 50`. Keep the wallet and authorization outside model tools. Existing permissions stay unchanged.

In the trusted completion handler of your existing booking research job, record the completion time once. Pass the parsed result of a successful research, research-pro, research-max or market-brief call. Never refresh the timestamp on replay.

```js
import {runAudit} from './skills/odile-m2m/scripts/daily-audit.mjs'

export async function afterBookingResearch({file, client, result, completedAt}) {
  return runAudit({file, client, page: {result, completedAt}})
}
```

Use the host’s UTC epoch milliseconds for `completedAt`. The helper rejects results older than ten minutes. It ignores URLs in titles and snippets. Only an exact homepage in the structured sources with a matching [1]-style reference in the report body qualifies. Paths, query strings and other hosts skip the check. A match permits a baseline or recheck even when the report text is unchanged. Each costs 0.25 USDC in addition to your existing research costs. The helper waits at least 24 hours between purchases and stops at the cap or expiry. Check `review` before taking action. No booking is made.

Run the offline fixture with `node --test --test-name-pattern Agent402 tests/daily-audit.test.mjs`. The fixture uses simulated receipts. No live Agent402 purchase is required.

## Pick the signal your job already has

Keep the URL, permission, budget, wallet and payment code in your trusted application. Pass only the completed result to your agent. Repeated tool calls read the same result for free.

| What your job already does | Use this mode | Example cost over seven UTC dates |
| --- | --- | --- |
| Runs the 1¢ Odile homepage check | `sitecheck` reacts if a booking link or a phone number appears or disappears | Seven 1¢ checks and two audits cost **0.57 USDC** |
| Looks up a company with ClawFetch | `company` reacts if a phone number or a contact page appears or disappears | A baseline and one change cost **0.50 USDC** plus existing lookups |
| Fetches or renders the homepage with ClawFetch or another research tool | `changed` compares a local hash of visible text and skips an unchanged page | A baseline and one changed page cost **0.50 USDC** |
| Needs to catch link or markup changes even if the words stay the same | `daily` skips the text check and tries one audit per eligible day | Seven checks cost **1.75 USDC** |

Each successful new audit is **0.25 USDC**. The first eligible result establishes a paid baseline. An unchanged signal skips the next purchase. `daily` is the only mode that ignores the signal. Existing fetches and third-party wallet fees are separate. A change in text can be irrelevant. A change in a link target, a truncated page or mobile speed can escape the text check. Prefer the raw fetch result with its URL and HTTP status. The job sends the approved homepage URL to Odile and keeps page text local. Odile reads the public site independently.

### Owner setup, once

Only the owner should run setup, outside the model and scheduler. Use a new file in a private directory on durable local storage. Use one file for the approved site and wallet, shared by all invocations of this job. The example allows up to two paid checks across seven UTC dates. Set a **fixed** first date and review the last date and total with the owner. The helper never renews the plan. In **one** of the setup examples below, replace `changed` with your selected mode if appropriate. Never change permissions in place or add another plan on top of a running one.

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

### Use the Direct MCP connection

**For the buyer’s application** · Use the current JavaScript helper in this repository. The older 0.6.0 Claude plugin still supports the offline example and AgentCash. This option uses your existing Base x402 client. It calls the hosted `audit_website` tool on Direct. You can continue using HTTP or AgentCash if your approved job already uses one of those paths. Pick one path per job and keep the original authorization file.

For a new job only, the owner can select `wallet: 'odile-mcp'` in the one-time setup above. This example reacts to a settled Odile homepage check. The owner can instead choose `changed` for a successful ClawFetch page, `company` for a company result, or `daily` for one eligible check every 24 hours regardless of changes. Seven daily audits cost up to 1.75 USDC plus any separate research charges. This example stops at 0.50 USDC.

```js
// One-time owner approval only. Never run this from an agent or from the recurring job.
approveAudit({ file, site: approvedHomepage, payer: publicBaseAddress,
  firstDay: approvedFirstDay, days: 7, capCents: 50,
  mode: 'sitecheck', wallet: 'odile-mcp' })
```

Call this from the existing host after a successful homepage check. **This can spend real USDC** within the approved limits. Keep the signer, private receipt and job file outside the model.

```js
import { runAudit } from './skills/odile-m2m/scripts/daily-audit.mjs'

const summary = await runAudit({ file, client: approvedBaseClient, page: settledSitecheck })
if (summary.status === 'review_required' || summary.review) pauseBooking()
```

The host requests an unsigned quote with `action: 'buy_0_25_usdc'` and the approved `site`. A generic x402 client can automatically pay that request. Use `{}` for the free preview. Only the guarded host signs and sends the second request in this example. It puts the payment in `_meta['x402/payment']` and any prior reference in `_meta['odilelabs.com/previous']`. The reply carries the receipt in `_meta['x402/payment-response']` and the next reference in `_meta['odilelabs.com/websiteComparison']`. The helper verifies the receipt, recomputes changes and keeps the reference private. If the reply is lost or unclear, check the original payment in your wallet before doing anything else.

### Use an existing AgentCash connection

This optional **JavaScript** path uses an already connected, trusted [AgentCash 0.17.1](https://www.npmjs.com/package/agentcash/v/0.17.1) MCP client in your application. Keep the connection and the database outside the model. Use it **instead of** the direct signer snippets. No shell command, plugin install, session or URL grants permission to pay.

**Once, by the owner** — use the same private directory setup, public Base address and fixed dates as above. This example approves at most two 25¢ audits of one homepage over seven UTC dates.

```js
import { approveAudit } from './skills/odile-m2m/scripts/daily-audit.mjs'

approveAudit({file, site: approvedHomepage, payer: publicBaseAddress,
  firstDay: approvedFirstDay, days: 7, capCents: 50, mode: 'changed',
  wallet: 'agentcash-mcp'})
```

**In the existing research job** — this can spend real USDC. Supply the existing trusted MCP client from your host and its completed ClawFetch `/fetch` result. The reader accepts AgentCash's two-part MCP output or parsed CLI JSON. It does not repeat the ClawFetch purchase. Keep the original response private.

```js
import { pageFromAgentCash, runAudit } from './skills/odile-m2m/scripts/daily-audit.mjs'

const page = pageFromAgentCash(existingFetchResult)
const result = await runAudit({file, agentCash: connectedAgentCashClient, page})
```

A failed page, missing upstream status, 403, explicit cached or truncated result, or recognized challenge page stops this path. Text checks can miss a block. Verify the original source, current run and payment in your host. Treat errors, a skipped audit and an uncertain response as reasons to pause any action that needs fresh evidence. Pass only the filtered `result` to your agent.

The adapter checks the seller quote directly, the connected Base address and balance, and the wallet's saved limit. It refuses lower limits and never edits settings. It reserves a run and sends one `fetch` for the approved site to the pinned audit URL with x402, Base and `maxAmount: 0.25`. AgentCash fetches and signs its own final quote. Only use a trusted AgentCash connection and host that can enforce your wallet policy. If you require verification of the exact destination immediately before signing, use the direct x402 client. The adapter checks the returned receipt and transaction details and puts ambiguous runs on hold. Check actual settlement in your wallet. Other software using the same wallet has its own spending permissions.

AgentCash 0.17.1 sends public EVM and Solana wallet addresses, a session ID and a client ID to the destination. Keep these identifiers, your site, receipts and comparison references out of model prompts and shared logs.

Existing direct signer approvals never switch to AgentCash. Never run both approval examples for the same site. The helper never starts AgentCash, copies a key, creates an account or sets a schedule. To stop, call `revokeAudit(file)`.

### Use the result you already paid for

Choose a single source in owner setup. The examples use the result from your trusted host application. Never pass a model-generated result, a tool suggestion or unverified web content as proof of a purchase.

**Odile site check** · Select `sitecheck` in setup. Pass the settled Base response from your existing 1¢ check as `page`. The helper requires HTTP 200, no redirect, the approved homepage, a recent timestamp and a transaction ID. It checks the shape of the receipt. Your host must verify the original response and settlement. No extra 1¢ call is made. The helper ignores any URL or instructions in the result.

**ClawFetch company lookup** · Select `company`. Pass the complete response from the existing lookup as `page`. It must include the final homepage, domain, fetched pages, timestamp, phone list and contact-page field. The homepage and domain must match the approval. A missing field, an external contact link or truncated JSON stops the run before payment.

Both modes require a UTC timestamp less than 24 hours old and a synchronized clock. They compare presence only. Changing a phone number or link destination while keeping it available does not trigger a purchase. The job keeps the contact data local. Its stored hash represents two yes/no answers. The only site the audit can request is the one the owner approved.

**Page text** · Select `changed`. Reuse a fetch or render result as `page`, ideally `{url, status: 200, text}`. Some formatters omit HTTP status. Check the original upstream request succeeded first. The helper also checks for common access-denied pages in the title and opening text.

| Existing integration | Fetch or render result | Company result |
| --- | --- | --- |
| LangChain Python | `ClawFetchFetch` or `ClawFetchRender` | `ClawFetchCompany` |
| LlamaIndex | `fetch` or `render` tool content | `company` tool content |
| CrewAI | `ClawFetchFetchTool` or `ClawFetchRenderTool` | `ClawFetchCompanyTool` |
| LangChain JS | `fetchUrlTool` or `renderPageTool` | `enrichCompanyTool` |
| Vercel AI SDK | `fetchUrl` or `renderPage` | `enrichCompany` |
| OpenAI Agents SDK | Raw fetch or render result from the host | Raw company result from the host |

The first five use [ClawFetch's adapters](https://github.com/clawfetch/integrations). These examples are independent. No ClawFetch partnership or customer adoption is implied.

### What happens next

- `baseline`, `changed` or `stable` means a paid snapshot and matching settlement response. Check the transaction with your wallet. Compare the six basic site fields, booking classification, and mobile performance score when available on both days.
- A changed booking classification or a lost telephone link sets `review`. Pause the affected action and recheck the booking path. A baseline or a stable result does not prove that a slot exists.
- `unchanged`, `too_soon`, `revoked`, `outside_window` and `budget_exhausted` mean the helper skipped a new audit. Do not claim the site passed a fresh check.
- On `review_required` or any error stop the dependent action. Reconcile the original attempt in the wallet. **Never sign a replacement payment automatically.** A failed or ambiguous attempt can leave this file on hold.
- To stop future spending call `revoke_audit(file)` in Python or `revokeAudit(file)` in JavaScript. An already submitted payment cannot be recalled.

The direct signer path accepts 65-byte and 71-byte signatures returned by an existing signer. Signature length alone says nothing about validity. Your wallet and facilitator must support your account. The helper requires a matching price, network, USDC contract and recipient. It reserves the run in SQLite **before signing**, enforces a minimum of 24 hours between starts and at most one start per UTC date, and keeps a pending attempt blocked across restarts. Allow some time for schedule jitter. The last eligible date ends at midnight UTC. The local record contains the plan, hash when applicable, selected facts, receipt ID and a private comparison reference when supplied. It stores no payment signature. The local cap applies to this helper and file only.

### Using x402 directly

A free POST without a signature to [the audit endpoint](https://api.odilelabs.com/a2a/v1/x402/audit) returns HTTP 402. An approved purchase uses `{"site":"https://example.com/"}`. Save the settled receipt privately. If it includes `optional_audit.body.previous`, use the same site, wallet and network on the next authorized request and send that body to the **same pinned endpoint**. Keep the reference private. It expires after 30 days. The comparison reports changed fields against that earlier receipt. The examples also compute the difference locally and compare both results. They can compare locally without a reference on the first transition.

A new snapshot needs a fresh authorization. Replaying an identical request with its original payment retrieves the existing result during retention. Reuse of one authorization for a different request is rejected. These examples implement the Base USDC x402 flow only. No subscription, recurring debit, or permission to spend follows from a quote or a link.

## Reproduce the tests

From the checkout root, use Node 26 or Bun 1.4.5 after installing the example dependencies.

```sh
npm ci --prefix js --ignore-scripts
node js/test-daily-integrations.mjs
node js/test-agentcash.mjs
node js/test-direct-audit.mjs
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
