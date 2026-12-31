#!/usr/bin/env bash
# Offline verification of archived matches. Writes to a new directory only.
set -euo pipefail
R=${1:?Supply the original reference path}
F=engine-core/experiments
E=$F/quiescence
S=engine-core/scripts
T=$(mktemp -d)
echo "Replay directory $T"
python3 "$E/study.py" "$E" "$R" --replay "$T"
cmp "$T/verified.json" "$E/verified.json"
cmp "$T/matches.json" "$E/matches.json"
node "$E/replay.mjs" > "$T/replay.json"
cmp "$T/replay.json" "$E/replay.json"
python3 "$S/verify_reference.py" --teacher "$R" --book engine-core/book/balanced8.pgn \
    --book "$F/expansion/development.pgn" --book "$F/forks/development.pgn" \
    --book "$F/threats/development.pgn" "$F"/{expansion,perspectives,forks}/matches.json \
    "$F/forks/longer.json" "$F"/{center,coordination,threats,passers,quiescence}/matches.json \
    > "$T/through-horizon.json"
cmp "$T/through-horizon.json" "$E/through-horizon.json"
