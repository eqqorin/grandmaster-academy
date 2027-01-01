set -euo pipefail
cd "$ND"
for c in 0 1;do
 (until [[ -s "reply-long-$((2+c)).jsonl" ]];do sleep 2;done
  taskset -c "$((6+c))" python3 start.py "$NW/guard" "$SF" guard "$c" > "$NW/guard-$c.jsonl") &
 if ((c==0));then a=$!;else b=$!;fi
done
wait "$a";wait "$b"
cat "$NW/guard-"{0,1}.jsonl > guard-start.jsonl
python3 standard.py guard
node standard.mjs guard
