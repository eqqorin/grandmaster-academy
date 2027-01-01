set -euo pipefail
until grep -qs '"complete":true' "$V/forcing-parent.jsonl" && test -s "$BZ/builds.json";do sleep 2;done
name=$(python3 -c 'import sys,json;print(json.load(open(sys.argv[1]))["selected"])' "$BZ/builds.json")
timed(){
 local core=$1 tag=$2 number=$3
 until grep -qs '"complete":true' "$V/forcing-$tag.jsonl"; do sleep 2;done
 taskset -c "$core" python3 scripts/gauntlet.py "$V/$name" "$REL" --book "$BZ/development.pgn" --offset "$((104+8*number))" --pairs 8 --ms 100 --out "$V/clock-$number.jsonl" > "$V/clock-$number.log"
 tail -1 "$V/clock-$number.log"
}
timed 5 fast 0 & a=$!
timed 6 rapid 1 & b=$!
timed 7 long 2 & c=$!
timed 8 deep 3 & d=$!
wait "$a";wait "$b";wait "$c";wait "$d"
