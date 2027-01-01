set -euo pipefail
taskset -c 4 python3 scripts/gauntlet.py "$T/net" "$REL" --ms 60 --pairs 36 --offset 92 --book "$L/development.pgn" --out "$T/net-clock.jsonl" > "$T/net-clock.log"
tail -1 "$T/net-clock.log"
