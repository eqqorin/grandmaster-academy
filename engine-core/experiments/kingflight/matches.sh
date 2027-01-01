set -euo pipefail
run() {
 local cpu=$1 name=$2 tag=$3 offset=$4 pairs=$5;shift 5
 local engine="$NW/$name"
 if [[ "$name" == direct ]]; then engine="$NOW";fi
 local stem="$name-$tag"
 taskset -c "$cpu" python3 scripts/gauntlet.py "$engine" "$@" --book "$ND/development.pgn" --offset "$offset" --pairs "$pairs" --out "$NW/$stem.jsonl" > "$NW/$stem.log"
 cp "$NW/$stem.jsonl" "$ND/"
 echo "$stem $(tail -1 "$NW/$stem.log")"
}
sfplay(){
 run "$1" "$2" "$3" "$4" "$5" "$SF" --full-reference --ms "$6"
}
standard(){
 taskset -c "$1" python3 "$ND/start.py" "$NW/$2" "$SF" "$2" > "$NW/$2-start.jsonl"
 cp "$NW/$2-start.jsonl" "$ND/"
}
pids=()
case "$1" in
initial)
 python3 "$ND/builds.py" "$NW" "$NOW" "$SF" > "$ND/builds.json"
 for i in {0..3}; do
  (sfplay "$i" direct "fast-$i" "$((4*i))" 4 200
   sfplay "$i" direct "long-$i" "$((16+2*i))" 2 500) & pids+=($!)
 done
 run 4 king parent 24 32 "$NOW" --nodes 16000 & pids+=($!)
 run 5 reply parent 72 32 "$NOW" --nodes 16000 & pids+=($!)
 standard 6 king & pids+=($!)
 standard 7 reply & pids+=($!)
 ;;
trial)
 ready=(direct-long-0 direct-long-1 direct-long-2 direct-long-3 king-parent reply-parent king-start reply-start)
 for i in {0..7};do
  if ((i<4));then n=king;start=56;else n=reply;start=104;fi
  j=$((i%4))
  (until [[ -s "$ND/${ready[$i]}.jsonl" ]];do sleep 3;done
   sfplay "$i" "$n" "fast-$j" "$((start+2*j))" 2 200
   sfplay "$i" "$n" "long-$j" "$((start+8+2*j))" 2 500) & pids+=($!)
 done
 ;;
confirm)
 until [[ -s "$ND/king-parent.jsonl" && -s "$ND/reply-parent.jsonl" ]];do sleep 5;done
 n=$(python3 "$ND/selection.py")
 echo "Selected $n"
 for i in {0..7};do
  if ((i<4));then trial=king;else trial=reply;fi
  (until [[ -s "$ND/$trial-long-$((i%4)).jsonl" ]];do sleep 5;done
   run "$i" "$n" "confirm-$i" "$((120+i*3))" 3 "$NOW" --ms 250
   sfplay "$i" "$n" "second-$i" "$((144+2*i))" 2 1000) & pids+=($!)
 done
 ;;
*) exit 1;;
esac
for pid in "${pids[@]}";do wait "$pid";done
