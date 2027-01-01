set -euo pipefail
python3 "$BZ/rematches.py"
retry() {
  local core=$1 model=$2 path=$3 last=$4
  until grep -qs '"complete":true' "$V/$last.jsonl";do sleep 2;done
  taskset -c "$core" python3 scripts/gauntlet.py "$path" "$SF" --book "$BZ/rematches.pgn" --pairs 3 --ms 150 --full-reference --out "$V/retry-$model.jsonl" > "$V/retry-$model.log"
  cp "$V/retry-$model.jsonl" "$BZ/"
  tail -1 "$V/retry-$model.log"
}
retry 7 forcing "$V/forcing" clock-2 & a=$!
retry 8 net "$T/net" clock-3 & b=$!
retry 3 direct "$REL" quarter & c=$!
wait "$a";wait "$b";wait "$c"
taskset -c 3 python3 "$BZ/rematches.py" "$SF"
for tag in retry-{direct,net,forcing};do taskset -c 3 node "$BZ/replay.mjs" "$tag" > "$V/$tag-replay.json";done
