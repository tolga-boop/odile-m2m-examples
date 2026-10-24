"""Run eight installed examples sequentially. No installs, LLMs, paid keys or retries."""
import argparse
import json
import subprocess
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
mode = parser.add_mutually_exclusive_group(required=True)
mode.add_argument('--dry', action='store_true')
mode.add_argument('--live', action='store_true')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
python = str(root / '.venv/bin/python')
tsx = str(root / 'js/node_modules/.bin/tsx')
commands = [
    ['bash', 'curl/demo.sh'],
    [python, 'python/demo.py'],
    [tsx, 'js/fetch.ts'],
    [tsx, 'js/mcp-client.ts'],
    [python, 'python/langchain_tool.py'],
    [python, 'python/crewai_tool.py'],
    [tsx, 'js/vercel-tool.ts'],
    [python, 'python/openai_agents_tool.py'],
]
if not Path(python).exists() or not Path(tsx).exists():
    parser.error('Install pinned dependencies using README setup first')
outdir = root / '.smoke'
outdir.mkdir(exist_ok=True)
outfile = outdir / ('live.jsonl' if args.live else 'dry.jsonl')
# Keep an interrupted run visible rather than silently reusing old proof.
outfile.write_text('')
for command in commands:
    result = subprocess.run(command + ['--live' if args.live else '--dry'], cwd=root,
                            capture_output=True, text=True, timeout=60)
    if result.returncode:
        raise SystemExit('FAILED ' + command[-1] + '; stopped without retry. Run that example directly to inspect.')
    try:
        evidence = json.loads(result.stdout.strip().splitlines()[-1])
        assert evidence['mode'] == ('live' if args.live else 'dry')
        assert evidence['state'] == 'TASK_STATE_COMPLETED'
        assert evidence['callback_check'] in ('verified', 'unverified')
    except (ValueError, KeyError, IndexError, AssertionError):
        raise SystemExit('Invalid evidence from ' + command[-1] + '; stopped')
    with outfile.open('a') as output:
        output.write(json.dumps(evidence) + '\n')
    print(json.dumps(evidence), flush=True)
print('8 examples passed; sanitized evidence: ' + str(outfile.relative_to(root)), flush=True)
