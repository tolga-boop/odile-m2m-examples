# Verified framework examples

[AgentSvc Web to Markdown](daily-audit.md#agentsvc-web-to-markdown) can reuse an existing daily scrape. An approved 5¢ baseline is followed by a new audit only on a booking or telephone link change. The trial stops when the quote changes.

[Agent402 metered chat](daily-audit.md#agent402-metered-chat) can request a booking check with `agent402BookingTool`. The buyer approves one homepage and a spending cap. The direct trial costs 5¢ per check while available, then stops. Chat fees are separate.

These invoke real framework tool objects locally, without asking a model to choose a tool. Default `--dry` uses only fixtures; `--live` is hardcoded to anonymous, free availability checks for the fictional `demo-club`. They never configure an LLM or accept credentials. CrewAI telemetry, LangChain/LangSmith tracing and OpenAI Agents tracing are disabled in their examples.

## Website research

[Agent402](daily-audit.md#agent402-research) can supply a numbered homepage citation to an owner-approved JavaScript job. The local test runs without funds using a synthetic report and simulated payments.

[OpenClaw 2026.12.12](daily-audit.md#openclaw) installed the skill from a pinned Git commit in a clean workspace. The CLI marked it eligible and visible to the model. Both offline demos ran from the installed directory. We did not use a paid model, a wallet or a running Gateway.

[Compare a booking path before acting](daily-audit.md). The Python and JS exercises use installed framework adapters, local HTTP fixtures and a fake signer. No payment or schedule. The paid host example requires owner approval and a separate x402 wallet.

[Mercator](daily-audit.md#mercator) can quote the pair without charging a wallet. Run `node js/mercator-preview.mjs` for the fixed example. The existing-job reader uses a simulated paid response in the offline tests.

## Install and run

From this repository, use Python 3.12 or 3.13 (CrewAI requires Python <3.14):

```sh
python3.12 -m venv .venv
.venv/bin/pip install -r requirements-lock.txt
npm --prefix js ci --ignore-scripts
.venv/bin/python python/langchain_tool.py --dry
.venv/bin/python python/crewai_tool.py --dry
.venv/bin/python python/openai_agents_tool.py --dry
js/node_modules/.bin/tsx js/vercel-tool.ts --dry
js/node_modules/.bin/tsx js/mcp-client.ts --dry
npm --prefix js run typecheck
```

Replace `--dry` with `--live` only for the fictional business. A live availability result includes its task ID and `callback_check`; the summary omits signed slots and other capability URLs. The MCP client checks the fictional card, uses the official SDK's Streamable HTTP transport at `https://odilelabs.com/mcp`, lists tools, and invokes `send_to_business` with `biz: "demo-club"`, `skill: "check_availability"`, and `data: {}`. It performs no business lookup. MCP dry mode uses the same SDK client and a real SDK server over `InMemoryTransport`, with a fixture tool; it sends nothing to the network.

## APIs and sources

| Framework | Exact direct package | Executed API | Official primary source |
| --- | --- | --- | --- |
| LangChain | `langchain-core==1.7.0` | `@tool`, then `tool.invoke({"live": false})` | [Tools](https://docs.langchain.com/oss/python/langchain/tools), [core tool source](https://github.com/langchain-ai/langchain/blob/master/libs/core/langchain_core/tools/base.py) |
| CrewAI | `crewai==1.15.30` | `@tool`, then `tool.run(live=False)` | [Custom tools, including direct run](https://docs.crewai.com/v1.15.30/en/learn/create-custom-tools), [telemetry source](https://github.com/crewAIInc/crewAI/blob/1.15.30/lib/crewai/src/crewai/telemetry/telemetry.py) |
| OpenAI Agents SDK | `openai-agents==0.20.0` | `@function_tool`, `ToolContext`, then `await tool.on_invoke_tool(context, json_args)` | [Tools](https://openai.github.io/openai-agents-python/tools/), [versioned ToolContext source](https://github.com/openai/openai-agents-python/blob/v0.20.0/src/agents/tool_context.py), [official direct-invocation tests](https://github.com/openai/openai-agents-python/blob/v0.20.0/tests/test_function_tool_decorator.py) |
| Vercel AI SDK | `ai@7.0.153`, `zod@4.6.7` | `tool({inputSchema, execute})`, then `await tool.execute(input, {toolCallId, messages, context})` | [tool reference](https://ai-sdk.dev/docs/reference/ai-sdk-core/tool); also checked installed `node_modules/ai/docs/07-reference/01-ai-sdk-core/20-tool.mdx` |
| MCP | `@modelcontextprotocol/sdk@1.32.2` | `Client.connect`, `listTools`, `callTool`, `StreamableHTTPClientTransport`; dry `McpServer` + `InMemoryTransport` | [Official TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk/tree/v1.x); checked installed client, transport and server declarations |

JS also pins `tsx@4.23.15`, `typescript@7.0.2` and `@types/node@24.19.2`; `package-lock.json` locks transitive packages. Python direct dependencies are in `requirements-frameworks.txt`; the clean Python 3.12 environment is frozen in `requirements-lock.txt`.

OpenAI Agents 0.24.0 was current when checked but requires OpenAI >=3.0, while CrewAI 1.15.30 requires OpenAI <3.0. Version 0.20.0 is the latest compatible Agents release checked and requires OpenAI >=2.45,<3. The pinned combination is installed and tested together; no model API is used.

## Local validation

All five examples completed dry tool invocations with JSON-only stdout. The three Python examples also passed with socket connect/connect_ex and DNS resolution blocked, with zero attempted connections; both JS examples passed with `fetch` replaced by a throwing stub. `pip check` found no broken requirements, all Python wrappers compiled, and the TypeScript typecheck passed.
