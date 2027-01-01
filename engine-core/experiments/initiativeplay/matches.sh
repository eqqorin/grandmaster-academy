set -euo pipefail
name=$1
shift
series(){
 local core=$1 tag=$2 offset=$3 pairs=$4
 shift 4
 taskset -c "$core" python3 scripts/gauntlet.py "$V/$name" "$@" --book "$BZ/development.pgn" --offset "$offset" --pairs "$pairs" --out "$V/$name-$tag.jsonl" > "$V/$name-$tag.log"
 date;tail -1 "$V/$name-$tag.log"
}
if [[ "$name" == activity ]];then
  n=0
else
  n=52
fi
if [[ "$1" == parent ]];then
  series "$2" parent "$n" 32 "$REL" --nodes 12000 --jobs "$3"
else
  series "$1" fast "$((n+32))" 8 "$SF" --full-reference --ms 150 & a=$!
  series "$2" rapid "$((n+40))" 8 "$SF" --full-reference --ms 150 & b=$!
  series "$3" long "$((n+48))" 2 "$SF" --full-reference --ms 500 & c=$!
  series "$4" deep "$((n+50))" 2 "$SF" --full-reference --ms 500 & d=$!
  wait "$a"; wait "$b"; wait "$c"; wait "$d"
fi
