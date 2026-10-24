#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:---dry}" in --dry|--live) ;; *) echo 'Use --dry or --live' >&2; exit 2;; esac
if [[ $# -gt 1 ]]; then exit 2; fi
if [[ ${1:---dry} == --dry ]]; then
  python3 -c 'import sys; sys.path.insert(0,"python"); from demo import run; import json; print(json.dumps(run("curl")))'
  exit
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base='https://api.odilelabs.com/a2a/v1/b/demo-club'
curl -q --fail --silent --show-error --max-time 30 "$base/agent-card.json" -o "$tmp/card.json"
python3 - "$tmp" <<'PY'
import sys,json,uuid
from pathlib import Path
sys.path.insert(0,'python')
from demo import BASE,envelope,data_for
p=Path(sys.argv[1]);card=json.loads((p/'card.json').read_text())
assert card['name']=='Demo Bay Club on Odile Direct'
assert any(i.get('url')==BASE for i in card['supportedInterfaces'])
assert any(s['id']=='take_message' for s in card['skills'])
(p/'request.json').write_text(json.dumps(envelope('m2m-curl-'+str(uuid.uuid4()),data_for('take_message'))))
PY
curl -q --fail --silent --show-error --max-time 30 "$base" -H 'Content-Type: application/json' --data-binary @"$tmp/request.json" -o "$tmp/response.json"
python3 - "$tmp/response.json" <<'PY'
import sys,json
sys.path.insert(0,'python')
from demo import summarize
print(json.dumps(summarize(json.load(open(sys.argv[1])),'curl','take_message',True)))
PY
