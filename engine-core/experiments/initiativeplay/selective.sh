set -euo pipefail
run_pair(){
  local cpu=$1 tag=$2 book=$3 offset=$4 ms=$5
  taskset -c "$cpu" python3 scripts/gauntlet.py "$V/select" "$SF" --book "$BZ/$book.pgn" --offset "$offset" --pairs 1 --ms "$ms" --full-reference --out "$V/$tag.jsonl" > "$V/$tag.log"
  cp "$V/$tag.jsonl" "$BZ/"
  date;echo "$tag";tail -1 "$V/$tag.log"
}
run_pair 1 selective-retry development 159 1000 & x=$!
until test -s "$BZ/selective.pgn";do sleep 1;done
run_pair 2 selective-a selective 0 500 & a=$!
run_pair 3 selective-b selective 1 500 & b=$!
run_pair 8 selective-c selective 2 500 & c=$!
until test -s "$BZ/race-check.json";do sleep 2;done
run_pair 0 selective-d selective 3 500 & d=$!
wait "$x";wait "$a";wait "$b";wait "$c";wait "$d"
