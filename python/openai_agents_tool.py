"""Invoke an OpenAI Agents function tool locally; no model or API key is used."""
import argparse
import asyncio
import json

from agents import function_tool, set_tracing_disabled
from agents.tool_context import ToolContext

from demo import run

set_tracing_disabled(True)


@function_tool(failure_error_function=None)
def check_demo_availability(live: bool = False) -> str:
    """Check availability at Odile's fictional demo club, using free sends only."""
    return json.dumps(run("openai-agents", live, "check_availability"))


async def main(live: bool) -> None:
    arguments = json.dumps({"live": live})
    context = ToolContext(
        context=None,
        tool_name=check_demo_availability.name,
        tool_call_id="demo-smoke",
        tool_arguments=arguments,
    )
    print(await check_demo_availability.on_invoke_tool(context, arguments))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry", action="store_true", help="Use the local fixture (default).")
    mode.add_argument("--live", action="store_true", help="Use the free fictional demo only.")
    args = parser.parse_args()
    asyncio.run(main(args.live))
