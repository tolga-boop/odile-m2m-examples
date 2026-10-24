"""Invoke a CrewAI tool locally; no crew, model or API key is used."""
import argparse
import json
import os

# Keep this standalone smoke example local apart from the explicit demo request.
os.environ["OTEL_SDK_DISABLED"] = "true"
os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
os.environ["CREWAI_TRACING_ENABLED"] = "false"

from crewai.tools import tool

from demo import run


@tool("check_demo_availability")
def check_demo_availability(live: bool = False) -> str:
    """Check availability at Odile's fictional demo club, using free sends only."""
    return json.dumps(run("crewai", live, "check_availability"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry", action="store_true", help="Use the local fixture (default).")
    mode.add_argument("--live", action="store_true", help="Use the free fictional demo only.")
    args = parser.parse_args()
    print(check_demo_availability.run(live=args.live))
