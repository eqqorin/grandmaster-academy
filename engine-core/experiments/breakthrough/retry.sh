set -euo pipefail
taskset -c 6 python3 scripts/gauntlet.py "$HW/finish" "$SF" --book "$HN/development.pgn" --offset 28 --pairs 1 --out "$HW/rematch.jsonl" --full-reference --ms 1000 > "$HW/rematch.log"
cp "$HW/rematch.jsonl" "$HN/"
tail -1 "$HW/rematch.log"
