"""Use installed framework tools with a fake site, clock, signer and HTTP response."""

from pathlib import Path
import os, sys, asyncio, json

os.environ.update(
    OTEL_SDK_DISABLED="true",
    CREWAI_DISABLE_TELEMETRY="true",
    CREWAI_TRACING_ENABLED="false",
    LANGCHAIN_TRACING_V2="false",
    LANGSMITH_TRACING="false",
    OPENAI_AGENTS_DISABLE_TRACING="1",
    DO_NOT_TRACK="1",
    HF_HUB_OFFLINE="1",
)
root = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(root / p) for p in ["skills/odile-m2m/scripts", "python", "tests"]]
from daily_audit_tools import website_audit_result
from test_daily_audit import TestDaily, SITE, step
from clawfetch import ClawFetch
from unittest.mock import create_autospec

origin = create_autospec(ClawFetch, instance=True, spec_set=True)


def run(fw, source):
    t = TestDaily()
    t.setUp()
    try:
        domain = 'plumbing.example.com'
        args = {'domain': domain} if source == 'company' else {'url': SITE}
        if source == 'company':
            t.plan['mode'] = 'company'
            t.signer.size = 71
        step.approve_audit(**t.plan)
        if fw == "langchain":
            from langchain_clawfetch import ClawFetchFetch, ClawFetchCompany, ClawFetchRender

            kit = dict(fetch=ClawFetchFetch, render=ClawFetchRender, company=ClawFetchCompany)
            tool = kit[source](client=origin)
            get = lambda: tool.invoke(args)
            read = lambda x: x.invoke({})
        elif fw == "llamaindex":
            from llama_index.tools.clawfetch import ClawFetchToolSpec

            tools = ClawFetchToolSpec(client=origin).to_tool_list()
            tool = next(x for x in tools if x.metadata.name == source)
            get = lambda: tool.call(**args).content
            read = lambda x: x.call().content
        elif fw == "crewai":
            from crewai_clawfetch import ClawFetchFetchTool, ClawFetchCompanyTool, ClawFetchRenderTool

            kit = dict(fetch=ClawFetchFetchTool, render=ClawFetchRenderTool, company=ClawFetchCompanyTool)
            tool = kit[source](client=origin)
            get = lambda: tool.run(**args)
            read = lambda x: x.run()
        elif fw == "openai":
            from agents.tool_context import ToolContext
            from agents import set_tracing_disabled

            set_tracing_disabled(True)
            get = lambda: getattr(origin, source)(**args)
            read = lambda x: asyncio.run(
                x.on_invoke_tool(
                    ToolContext(
                        context=None,
                        tool_name=x.name,
                        tool_call_id="qa",
                        tool_arguments="{}",
                    ),
                    "{}",
                )
            )
        else:
            raise ValueError("Choose langchain, llamaindex, crewai or openai")
        outcomes = []
        for day, text in enumerate(["Book now", "Book now", "Call only"]):
            origin.fetch.return_value = {
                "title": "Example",
                "url": SITE,
                "text": text,
                "status": 200,
            }
            if day:
                t.now += 86400
            origin.render.return_value = dict(title='Example', url=SITE, text=text)
            origin.company.return_value = t.signal('company', phones=[] if day == 2 else ['+12025550101'])
            snapshot = get()
            value = t.execute(snapshot)
            view = website_audit_result(fw, value)
            assert json.loads(read(view)) == value
            assert json.loads(read(view)) == value
            outcomes.append(value["status"])
        print(
            fw, source, outcomes, t.signer.signs, t.sends, "offline, 0 USDC spent", flush=True
        )
        assert (
            outcomes == ["baseline", "unchanged", "changed"]
            and t.signer.signs == 2
            and t.sends == 2
        )
    finally:
        t.doCleanups()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit("Give at least one framework name")
    for fw in sys.argv[1:]:
        for source in ('fetch', 'render', 'company'):
            run(fw, source)
