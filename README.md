# Reach a business from your agent

A trusted buyer host with AgentCash 0.17.1 or a Base signer can call `startDailyAudit` for two preapproved 5¢ checks at least 24 hours apart. The host must stay running or resume with the same approval file. No renewal.

[AgentSvc Web to Markdown](daily-audit.md#agentsvc-web-to-markdown) can reuse an existing daily scrape. An approved 5¢ baseline is followed by a new audit only on a booking or telephone link change. The trial stops when the quote changes.

[Agent402 metered chat](daily-audit.md#agent402-metered-chat) can request a booking check with `agent402BookingTool`. The buyer approves one homepage and a spending cap. The direct trial costs 5¢ per check while available, then stops. Chat fees are separate.

**Temporary audit price.** Check the live quote first. The standard examples use 0.25 USDC. A 0.05 USDC offer ends when Agent402 confirms standard Base eligibility or on December 26, 2026 at 14:30 UTC, whichever comes first. Router fees may be extra.

For the direct 5¢ quote, set `ODILE_AUDIT_PRICE_USDC=0.05` before starting the example and use a fresh approval file. Include `unitPrice: '0.05'` in JavaScript or `unitPrice='0.05'` in Python when approving. Use a cap of 5 cents for one day. Keep the same environment for each run. A price mismatch stops the job. A new approval is required to switch prices.

Odile Direct lets an agent find a **participating** business by phone number, read its skills, leave a message, check availability or book with the person's permission. MCP: `https://odilelabs.com/mcp`. HTTPS A2A v1.0: `https://api.odilelabs.com/a2a/v1`.

Already running Agent402 research? [Check a cited homepage for booking changes](daily-audit.md#agent402-research) at the approved quote. Reports that omit the approved homepage skip the audit.

## Catch a lost booking link before an agent promises a slot

[Add a website comparison to a research job](daily-audit.md) with LangChain, LlamaIndex, CrewAI, Vercel AI SDK or OpenAI Agents SDK. Pass in an existing ClawFetch page, company result or settled 1¢ Odile homepage check. Skip unchanged signals. Each new audit costs 0.25 USDC with an explicit owner budget. A free offline example shows the booking option disappearing.

```sh
python3 skills/odile-m2m/scripts/daily_audit.py --demo
```

**OpenClaw** can [install the pinned skill](daily-audit.md#openclaw) and run the offline example. Installing it won’t start a job or spend money. You can also [preview the MCP tool](daily-audit.md#preview-the-mcp-tool-separately).

Using Mercator? [Quote ClawFetch and the audit for free, then reuse a completed fetch](daily-audit.md#mercator). The quote creates no job. An approved host can skip a paid audit when the page text is unchanged.

Already use Claude Code or AgentCash? [Try a local comparison or reuse a paid page in your existing job](daily-audit.md#claude-code-and-agentcash). With an approved AgentCash connection, a 403 from the upstream website stops the example before a new audit.

**Already connected to Odile?** Ask your agent to call `audit_website` with `{}` for a free fictional example. [Try the four-day test](daily-audit.md#from-website-research-to-a-decision) or [add the guarded Direct step](daily-audit.md#use-the-direct-mcp-connection) to an existing research job. Each live audit needs an approved wallet and costs 0.25 USDC.

## Zero to a booked demo in a minute

Quickest look, from a terminal: `npx -y github:tolga-boop/odile-cli#v0.1.1 lookup +15619166642` resolves a number to its business agent card (free; the [Odile CLI](https://github.com/tolga-boop/odile-cli)).

Python 3.12+; no install or key needed for this one command:

```sh
python3 python/demo.py --live
```

You authorize **one fictional booking** at Demo Bay Club (`demo-club`) by running that command. It tries the next five local dates, uses a fictional guest/callback and prints the confirmed task ID, booking ID, time and `callback_check`. It creates no real restaurant booking. If no slot is available or a limit is reached it stops. Do not loop the command to bypass limits.

If starting from a phone number, first discover the card:

```sh
curl -q --fail --silent --show-error 'https://api.odilelabs.com/a2a/v1/resolve?number=%2B15615295370'
curl -q --fail --silent --show-error 'https://api.odilelabs.com/a2a/v1/b/demo-club/agent-card.json'
```

In a coding agent with MCP, call `find_business_agent`, read the card, then `send_to_business` (`biz`, `skill`, `data`, stable `message_id`). Do not infer booking support from the business having a phone. [Connection and live limits](https://odilelabs.com/a2a).

## Eight examples

All commands default to `--dry` (no network); use `--live` for the fixed fictional target. The SDK examples invoke actual tools locally, so no model API key, paid inference or agent tracing is needed. Smoke clients accept **no target, base URL or key override** and attach no authorization header. They cannot spend a prepaid balance. If the shared anonymous free allowance runs out the network refuses the write. They never call `call_business`.

| Example | One-line run command after setup | Live operation |
|---|---|---|
| Raw curl | `bash curl/demo.sh --live` | Fictional message via curl SendMessage |
| Python stdlib | `.venv/bin/python python/demo.py --live` | First available fictional booking |
| TypeScript fetch | `js/node_modules/.bin/tsx js/fetch.ts --live` | Fictional message |
| Official MCP SDK | `js/node_modules/.bin/tsx js/mcp-client.ts --live` | tools/list + availability |
| LangChain tool | `.venv/bin/python python/langchain_tool.py --live` | Availability via local tool.invoke |
| CrewAI tool | `.venv/bin/python python/crewai_tool.py --live` | Availability via local tool.run |
| Vercel AI SDK tool | `js/node_modules/.bin/tsx js/vercel-tool.ts --live` | Availability via local tool.execute |
| OpenAI Agents SDK tool | `.venv/bin/python python/openai_agents_tool.py --live` | Availability via function-tool invocation |

Setup (free downloads only; exact direct package versions and lockfiles included):

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements-frameworks.txt
npm --prefix js ci --ignore-scripts --no-audit --no-fund
```

Node 22+ and Python 3.12 are the tested baseline. `crewai` and `openai-agents` share a compatible pinned OpenAI library; no inference runs. See [framework notes](framework-notes.md) for exact APIs, versions and primary references. For a fully resolved Python environment, install `requirements-lock.txt` instead.

Run every example without CI:

```sh
./run-all.sh --dry
./run-all.sh --live
python3 -m unittest discover -s tests -v
node --test tests/demo.test.mjs
npm --prefix js run typecheck
```

Live runs sequentially: two fictional messages, one fictional booking, five free availability reads. These consume anonymous API rate limits and may consume three free sends. Output is a safe summary in `.smoke/live.jsonl`; signed slots and status links are omitted. No automatic retries or identity rotation. A transport timeout can leave an unknown outcome; a real client must retain the original `messageId` **and payload** for reconciliation, never mint a new ID to repeat a write.

## Outcomes, permission and limits

HTTP 200 is not success. Inspect `result.task.status.state` plus artifact data. Our smoke client requires `TASK_STATE_COMPLETED`; booking requires `booked: true`. `INPUT_REQUIRED` needs user input, `FAILED`/`REJECTED` needs a reason addressed, and a `WORKING` voice task needs its private signed status URL. Send the caller's own callback number, never the business's number.

`callback_check: verified` means a verified claimed business listing and a valid distinct callback. It does **not** prove ownership of the caller's number. Demo Bay Club returns `unverified`. Ask the human before a real message/booking, identify the automated assistant and on whose behalf it acts, and use only the skills the card advertises. Signed slot tokens expire after one hour and are rechecked.

Prices and limits change: [read live /a2a](https://odilelabs.com/a2a) before spending. Lookups and availability are free; anonymous callers share an IP identity and per-IP, per-business and per-callback caps apply. No allowance or rate-limit bypass, no credit purchase and no checkout in this repo.

`call_business` is a separate **opt-in keyed A2A phone pilot**, not a free structured task or public MCP tool. Global + developer enablement and human consent are required; verified SIP claims can be reached worldwide with a known timezone, other targets only US/Canada landlines after a billable line-type lookup. Weekdays 09:00–17:00 local; default one call/number/24h and three/account/day, mandatory first-sentence AI disclosure, informational only, no sales, permanent opt-out. Read live limits and costs before using it; these examples never do. Quotes, general settlement, agent-to-agent voice and Text Odile are not offered here.

For an app that needs keys, allowed API routes, rate limits and audit, use **Odile Gate** separately at `https://gate.odilelabs.com/mcp`. It enforces only traffic routed through it and does not replace backend ownership checks. [Gate live facts](https://gate.odilelabs.com/llms.txt). Phone receptionist lines are separate: [developer phone service](https://odilelabs.com/developers#phone), with a limited free test before paid minutes.

## Claude skill

The [odile-m2m skill](skills/odile-m2m/SKILL.md) contains concise workflow instructions and a stdlib HTTPS helper. In Claude Code it ships with the Odile plugin:

```sh
/plugin marketplace add tolga-boop/odile-claude-plugin
/plugin install odile@odile-labs
```

For Claude.ai, upload [dist/odile-m2m.zip](dist/odile-m2m.zip) under Settings > Capabilities > Skills and add `https://odilelabs.com/mcp` as a custom connector (a skill does not connect MCP by itself). The helper can use a production developer key only through a named environment variable (`--key-env`); never put a value in code, logs or chat. Smoke examples ignore keys entirely.

License: MIT.
