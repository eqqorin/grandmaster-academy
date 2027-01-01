set -euo pipefail
series(){
 local core=$1 tag=$2 offset=$3 pairs=$4
 shift 4
 taskset -c "$core" python3 scripts/gauntlet.py "$T/lite" "$@" --book "$L/followup.pgn" --offset "$offset" --pairs "$pairs" --out "$T/$tag.jsonl" > "$T/$tag.log"
 date;tail -1 "$T/$tag.log"
}
series 0,1,2 lite-parent 0 48 "$REL" --nodes 12000 --jobs 3 & a=$!
series 3 lite-clock 60 24 "$REL" --ms 50 & b=$!
series 5 lite-external 48 8 "$SF" --full-reference --ms 150 & c=$!
series 8 lite-longer 56 4 "$SF" --full-reference --ms 350 & d=$!
wait "$a";wait "$b";wait "$c";wait "$d"
