set -euo pipefail
until grep -qs '"complete":true' "$V/forcing-parent.jsonl"; do sleep 2;done
python3 "$BZ/pick.py" "$V" "$REL" "$SF" > "$BZ/builds.json"
name=$(python3 -c 'import sys,json;print(json.load(open(sys.argv[1]))["selected"])' "$BZ/builds.json")
echo "$name selected"
series(){
 local core=$1 tag=$2 offset=$3 pairs=$4
 shift 4
 taskset -c "$core" python3 scripts/gauntlet.py "$V/$name" "$@" --book "$BZ/development.pgn" --offset "$offset" --pairs "$pairs" --out "$V/$tag.jsonl" > "$V/$tag.log"
 date;tail -1 "$V/$tag.log"
}
normal(){
 taskset -c 0 python3 "$BZ/start.py" "$V/$name" "$SF" > "$BZ/start.jsonl"
 python3 "$BZ/standard.py"
 node "$BZ/standard.mjs"
}
normal & normal_pid=$!
(series 1 second-a 158 1 "$SF" --full-reference --ms 1000;series 1 blitz-a 136 8 "$SF" --full-reference --ms 150) & a=$!
(series 2 second-b 159 1 "$SF" --full-reference --ms 1000;series 2 blitz-b 144 8 "$SF" --full-reference --ms 150) & b=$!
(until [[ -f "$BZ/forcing-continue-500.jsonl" ]] && [[ $(wc -l < "$BZ/forcing-continue-500.jsonl") == 2 ]];do sleep 2;done
 series 3 quarter 152 6 "$SF" --full-reference --ms 250) & c=$!
wait "$normal_pid";wait "$a";wait "$b";wait "$c"
