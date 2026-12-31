#!/usr/bin/env bash
# Run only a new, separate reproduction. A partial or complete log blocks a second start.
set -euo pipefail
E=engine-core/experiments/continuation
S=engine-core/scripts
D=${1:?combined build and checked preflight reports}
TRIAL=${2:?continuation build}
REF=${3:?native offline reference}
BOOK=engine-core/experiments/quiescence/development.pgn
for log in "$D"/both-{external,continuation}.jsonl; do test ! -e "$log"; done
python3 - "$E" "$D" "$TRIAL" "$REF" "$BOOK" <<'PY'
from pathlib import Path
from hashlib import sha256
import json,sys
e,d,trial,ref,book=map(Path,sys.argv[1:])
def digest(path): return sha256(path.read_bytes()).hexdigest()
def read(path): return json.loads(path.read_text())
assert digest(book)=='3c2be4624c3a2c21da293e524eb452400493ee84afd5f7e109e2b0bfea753e17'
assert digest(e/'COMBINE.md')=='5384cbd58675de4e170e5855295dc6f5b143fff76c260174c54a950e00bb2726'
prior=read(e/'second/matches.json')
assert prior['return-external']['hashes']==[digest(trial),digest(ref)]
assert all(row['complete'] for row in prior.values())
both=digest(d/'both-uci')
assert read(d/'combined-endings.json')['engine']==both
for n in (10000,20000):
    score=read(d / f'both-{n}.json')
    assert score['nodes']==n and score['engines']==[prior['return-default']['hashes'][1],both]
    assert score['checks']==1279 and score['puzzles']==digest(Path('assets/problems.json'))
PY
taskset -c 6 python3 "$S/gauntlet.py" "$D/both-uci" "$REF" --full-reference --ms 150 --jobs 1 \
  --book "$BOOK" --offset 96 --pairs 8 --out "$D/both-external.jsonl"
taskset -c 0,1 python3 "$S/gauntlet.py" "$D/both-uci" "$TRIAL" --nodes 12000 --jobs 2 \
  --book "$BOOK" --offset 104 --pairs 24 --out "$D/both-continuation.jsonl"
