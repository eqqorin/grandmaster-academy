set -euo pipefail
mkdir -p "$V/additional"
round_pair() {
  local core=$1 model=$2 path=$3 waittag=$4
  until test -s "$V/$waittag-replay.json";do sleep 2;done
  taskset -c "$core" python3 scripts/gauntlet.py "$path" "$SF" --book "$BZ/development.pgn" --offset 159 --pairs 1 --ms 500 --full-reference --out "$V/round-$model.jsonl" > "$V/round-$model.log"
  cp "$V/round-$model.jsonl" "$BZ/"
  date;echo "$model";tail -1 "$V/round-$model.log"
}
round_pair 7 activity "$V/activity" clock-2 & a=$!
round_pair 8 direct "$REL" clock-3 & b=$!
round_pair 1 net "$T/net" blitz-a & c=$!
round_pair 5 forcing "$V/forcing" forcing-long & d=$!
wait "$a";wait "$b";wait "$c";wait "$d"
python3 "$BZ/follow.py" "$SF"
for tag in round-{activity,direct,net,forcing};do node "$BZ/replay.mjs" "$tag" > "$V/additional/$tag-replay.json";done
