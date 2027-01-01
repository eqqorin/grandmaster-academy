set -euo pipefail
run_pair() {
    local index=$1 ms
    shift
    for ms in "$@"; do
        local name=clock-$index-$ms
        taskset -c "$((index+4))" python3 scripts/gauntlet.py "$REL" "$SF" --full-reference \
           --book "$I/development.pgn" --pairs 1 --offset "$index" --ms "$ms" --out "$J/$name.jsonl" > "$J/$name.log"
        date; echo "$name"; tail -1 "$J/$name.log"
    done
}
run_pair 0 150 1000 & a=$!
run_pair 1 1000 150 & b=$!
run_pair 2 150 1000 & c=$!
run_pair 3 1000 150 & d=$!
wait "$a"; wait "$b"; wait "$c"; wait "$d"
