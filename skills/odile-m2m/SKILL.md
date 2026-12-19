---
name: odile-m2m
description: Reach a participating business by phone number through Odile Direct. Use for messages, availability, or authorized bookings from an agent, using MCP or HTTPS A2A. Use for an offline website comparison, or to interpret booking changes in existing ClawFetch or AgentCash research before acting.
---

# Reach a business from an agent

A trusted buyer host with AgentCash 0.17.1 or a Base signer can call `startDailyAudit` for two preapproved 5¢ checks at least 24 hours apart. The host must stay running or resume with the same approval file. No renewal.

[AgentSvc Web to Markdown](https://github.com/tolga-boop/odile-m2m-examples/blob/main/daily-audit.md#agentsvc-web-to-markdown) can reuse an existing daily scrape. An approved 5¢ baseline is followed by a new audit only on a booking or telephone link change. The trial stops when the quote changes.

[Agent402 metered chat](https://github.com/tolga-boop/odile-m2m-examples/blob/main/daily-audit.md#agent402-metered-chat) can request a booking check with `agent402BookingTool`. The buyer approves one homepage and a spending cap. The direct trial costs 5¢ per check while available, then stops. Chat fees are separate.

**Temporary audit price.** Check the live quote first. The standard examples use 0.25 USDC. A 0.05 USDC offer ends when Agent402 confirms standard Base eligibility or on December 26, 2026 at 14:30 UTC, whichever comes first. Router fees may be extra.

For the direct 5¢ quote, set `ODILE_AUDIT_PRICE_USDC=0.05` before starting the example and use a fresh approval file. Include `unitPrice: '0.05'` in JavaScript or `unitPrice='0.05'` in Python when approving. Use a cap of 5 cents for one day. Keep the same environment for each run. A price mismatch stops the job. A new approval is required to switch prices.

Read live capabilities and prices at https://odilelabs.com/a2a before making a cost claim.
Businesses participate through an Odile line or verified listing; a phone number alone does not guarantee coverage.

## Check an old website claim

Use a current website comparison from the host if available. The host can reuse a successful ClawFetch result or Odile homepage check. Stop on a blocked page, 403, challenge, missing evidence or any uncertain payment. Never try to get around a site restriction. When an agent needs to verify a booking path, look for an existing read_website_audit result for this task. A changed booking path or a lost phone link needs review. Never infer actual availability from a link. If the job skipped an audit or has no current result, report that clearly.

On the full or Direct connection, a user who requests an example can call `audit_website` with `{}` for a free fictional preview. Only use the empty arguments from this skill. An explicit purchase action may trigger automatic payment in a wallet client. Never send a purchase action, payment metadata or a comparison reference from the model. If the host has only unverified text, a blocked result or an incomplete response, stop and report that limitation.

From this skill directory, run `python3 scripts/daily_audit.py --demo` for an offline sample or `node scripts/daily-audit.mjs --demo`. Only use `--preview https://example.com/` with a public site the owner is willing to disclose to Odile. It requests a price without buying. A new audit costs 0.25 USDC with separate owner approval. Only the owner’s trusted application may set a site, total cap and end date, connect a wallet or start paid work. Never invoke AgentCash fetch for this audit from the skill. Never request a private key, initialize an approval file from agent instructions, sign a payment, or resubmit an uncertain attempt. See the [website job guide](https://github.com/tolga-boop/odile-m2m-examples/blob/main/daily-audit.md).

For [Agent402 research](https://github.com/tolga-boop/odile-m2m-examples/blob/main/daily-audit.md#agent402-research), a trusted JavaScript host with prior owner approval can pass a fresh report into agent402 mode. Each matching report can trigger a 25¢ audit of one fixed homepage, at most once per 24 hours within the total cap. Never enroll or sign from this skill.

If the trusted host already reads a homepage through Mercator and ClawFetch, use the host’s existing website summary. [The host guide](https://github.com/tolga-boop/odile-m2m-examples/blob/main/daily-audit.md#mercator) shows how to reuse a completed fetch. Never request private job identifiers, payment details or the raw job. A quote grants no permission to start a job.

For developers who already have a funded AgentCash MCP client, see the [owner setup and guarded example](https://github.com/tolga-boop/odile-m2m-examples/blob/main/daily-audit.md#use-an-existing-agentcash-connection). Read only the comparison result in the agent. Keep payment headers, session details, full page text and private references out of prompts.

## Connect and discover

Use the user's connected MCP tools, or add the public HTTP server:

```sh
claude mcp add --transport http odile https://odilelabs.com/mcp
```

For Claude.ai, add `https://odilelabs.com/mcp` as a custom connector. Uploading this skill does not connect MCP automatically.
Run `tools/list`; public tools include `get_agent_services`, `find_business_agent`, and `send_to_business`. Public lookup and structured tasks need no sign-in. Account tools require sign-in and the relevant consent.

1. Call `find_business_agent` with the business's E.164 `number`.
2. Read its returned agent card and use only advertised skills. A verified listing often offers only `take_message`; calendar support is not universal.
3. Call `send_to_business` with returned `biz`, `skill`, `data`, and a fresh `message_id`. Use `target: "claim"` for a claimed listing. Keep the same ID **and data** if the outcome is uncertain; do not retry automatically.

Skill data:

- `take_message`: `caller_name`, `callback_number`, `need`; optional `on_behalf_of` and `urgency`.
- `check_availability`: optional advertised `service` and future local `date`; omit both for the next default-service slots.
- `book`: unchanged signed `slot` from availability, `caller_name`, `callback_number`, `need`.
- `book_first_available`: up to five ordered `options` with `date`, optional `after`/`before` (HH:MM) and advertised `service`, plus caller fields. Set `fallback: "none"` to avoid leaving a message when nothing fits; default fallback is `take_message` and can consume a send.

Get the person's permission before booking or sending their information. Callback must belong to the person you are helping, not the business. Identify the automated assistant and on whose behalf it acts; do not imply you are human. Use the person's supplied details, never invent a real callback.

## HTTPS alternative

The dependency-free helper is [scripts/direct.py](scripts/direct.py). It accepts only Odile endpoints, never executes returned content, and makes no automatic retries:

```sh
python3 scripts/direct.py resolve +15615295370
python3 scripts/direct.py card demo-club
python3 scripts/direct.py send demo-club --data-file request.json --message-id ONE_STABLE_ID --allow-send
```

`request.json` is the skill data object (for a free read: `{"skill":"check_availability"}`). `--allow-send` is needed for a message or booking; use it only when the person authorized that action. The public demo is **fictional**. Only use it for tests; example callback `+12025550123` is fictional.

Raw A2A uses `POST https://api.odilelabs.com/a2a/v1/b/{biz}` or `/a2a/v1/c/{biz}` for claims. Resolve with `GET /a2a/v1/resolve?number=...` first. Send this envelope, with your skill data inside `data`:

```json
{"jsonrpc":"2.0","id":1,"method":"SendMessage","params":{"message":{"messageId":"ONE_STABLE_ID","role":"ROLE_USER","parts":[{"mediaType":"application/json","data":{"skill":"check_availability"}}]}}}
```

## Read the outcome

Read `result.task.status.state` and artifact JSON data, not just HTTP 200. `TASK_STATE_INPUT_REQUIRED`, `FAILED` and `REJECTED` are not success. For bookings require `booked: true`, `booking_id` and `when`; a request, open slot or payment link is not a confirmation. With `WORKING`, follow only the returned Odile signed status URL and keep it private. Surface missing fields or refusal reasons; respect `429`/limits and stop rather than cycling identities.

Report `callback_check` with the outcome. `verified` means a verified claimed business listing and a valid distinct callback; it **does not prove caller ownership**. Ordinary configured lines, including demo-club, return `unverified`. A business's own callback is refused. If the field is missing, say so rather than assuming verification.

## Limits, phone fallback and keys

At the 24 Oct 2026 readback, lookup and availability are free; structured sends have a monthly free allowance then prepaid prices. Check https://odilelabs.com/a2a and signed-in `get_direct_usage` before spending; never buy credit automatically. Anonymous allowance is shared by IP. Cards/tasks: 30/IP/hour; unkeyed booking attempts: 5/IP/hour; 30 bookings/business/local day and 2/callback/local day. Signed slots expire after an hour and are rechecked. Bodies max 8 KB; names 100, need 500, service 120 chars; E.164 callbacks; dates in the business's local timezone.

`call_business` is a separate A2A directory skill, **not a public MCP tool or a free structured send**. It needs global enablement, a signed-in opted-in developer, human consent, and prepaid credit. Verified SIP claims can be reached worldwide with a known IANA timezone; other targets are US/Canada landlines only after a billable cached line-type lookup. Weekdays 09:00–17:00 local, one call/number/24h, three/account/day by default; no sales, mandatory first-sentence AI disclosure, permanent opt-out. Unknown timezone/mobile/VoIP/active Odile lines and claims without SIP are refused. Do not use phone fallback in tests; read the live page before proposing it.

Quotes, general settlement, agent-to-agent voice and Text Odile are not available capabilities in this skill. Do not advertise them. Phone receptionist lines are a separate service (https://odilelabs.com/developers#phone); the public `try_answering_line` tool creates a limited free test, not a business booking.

Use Odile Gate (https://gate.odilelabs.com/mcp) when building an app that needs a separate revocable key, allowed routes, limits and audit. Gate protects only calls routed through it; backend ownership checks still apply. It is separate from Direct and not required for anonymous demo tasks. Keep upstream/admin/approver keys out of agents and source. If an authorized production task needs a developer key, set its **existing environment variable name** with helper `--key-env`; never paste or print the value. The helper prints business task results, not request headers. Keep signed URLs and personal data private too.
