"""Invoke a LangChain tool locally; no model or API key is used."""
import argparse
import json
import os

os.environ["LANGCHAIN_TRACING_V2"] = "false"
os.environ["LANGSMITH_TRACING"] = "false"

from langchain_core.tools import tool

from demo import run


@tool
def check_demo_availability(live: bool = False) -> dict:
    """Check availability at Odile's fictional demo club, using free sends only."""
    return run("langchain", live, "check_availability")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry", action="store_true", help="Use the local fixture (default).")
    mode.add_argument("--live", action="store_true", help="Use the free fictional demo only.")
    args = parser.parse_args()
    result = check_demo_availability.invoke({"live": args.live})
    print(json.dumps(result))
