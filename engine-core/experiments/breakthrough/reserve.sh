set -euo pipefail
pids=()
for n in {0..5}; do
 tag="finish-reserve-$n"
 taskset -c "$((2+n))" python3 scripts/gauntlet.py "$HW/finish" "$SF" --book "$HN/development.pgn" --offset "$((72+2*n))" --pairs 2 --out "$HW/$tag.jsonl" --full-reference --ms 1000 > "$HW/$tag.log" &
 pids+=($!)
done
for pid in "${pids[@]}"; do wait "$pid"; done
for n in {0..5};do
 cp "$HW/finish-reserve-$n.jsonl" "$HN/"
 tail -1 "$HW/finish-reserve-$n.log"
done
