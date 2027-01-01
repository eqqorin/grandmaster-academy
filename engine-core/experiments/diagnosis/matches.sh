set -euo pipefail
series(){
 local core=$1 tag=$2 offset=$3 pairs=$4
 shift 4
 taskset -c "$core" python3 scripts/gauntlet.py "$J/speed-uci" "$@" --book "$I/development.pgn" --offset "$offset" --pairs "$pairs" --out "$J/$tag.jsonl" > "$J/$tag.log"
 date;tail -1 "$J/$tag.log"
}
series 3 speed-external 52 8 "$SF" --full-reference --ms 150 & a=$!
series 6 speed-longer 60 4 "$SF" --full-reference --ms 500 & b=$!
series 0,1 speed-parent 36 16 "$REL" --nodes 12000 --jobs 2 & c=$!
wait "$a"; wait "$b"; wait "$c"
