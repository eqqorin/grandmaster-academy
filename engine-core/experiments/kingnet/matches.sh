set -euo pipefail
series(){
 local core=$1 tag=$2 offset=$3 pairs=$4 exe=$5
 shift 5
 taskset -c "$core" python3 scripts/gauntlet.py "$T/$exe" "$@" --book "$L/development.pgn" --offset "$offset" --pairs "$pairs" --out "$T/$tag.jsonl" > "$T/$tag.log"
 date;tail -1 "$T/$tag.log"
}
series 6 net-external 80 8 net "$SF" --full-reference --ms 150 & a=$!
series 7 net-longer 88 4 net "$SF" --full-reference --ms 350 & b=$!
series 0,1,2,3 net-parent 32 48 net "$REL" --nodes 12000 --jobs 4 & c=$!
wait "$a"; wait "$b"; wait "$c"
