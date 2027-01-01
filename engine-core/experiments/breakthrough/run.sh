set -euo pipefail
name=$1
base=$2
run(){
 local core=$1 tag=$2 off=$3 count=$4
 shift 4
 taskset -c "$core" python3 scripts/gauntlet.py "$HW/$name" "$@" --book "$HN/development.pgn" --offset "$((base+off))" --pairs "$count" --out "$HW/$name-$tag.jsonl" > "$HW/$name-$tag.log"
 echo "$name-$tag $(tail -1 "$HW/$name-$tag.log")"
 cp "$HW/$name-$tag.jsonl" "$HN/"
}
run 1,2 parent 0 24 "$REL" --nodes 12000 --jobs 2 & a=$!
run 3 fast 24 4 "$SF" --full-reference --ms 200 & b=$!
run 4 swift 28 4 "$SF" --full-reference --ms 200 & c=$!
run 5 long 32 2 "$SF" --full-reference --ms 500 & d=$!
run 6 deep 34 2 "$SF" --full-reference --ms 500 & e=$!
taskset -c 7 python3 "$HN/start.py" "$HW/$name" "$SF" "$name" > "$HW/$name-start.jsonl" & f=$!
wait "$a"; wait "$b";wait "$c";wait "$d";wait "$e";wait "$f"
cp "$HW/$name-start.jsonl" "$HN/"
