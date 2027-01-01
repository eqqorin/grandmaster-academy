set -euo pipefail
cd "$ND"
pids=()
declare -A used
for color in 0 1; do
  while true; do
    for core in {0..7}; do
      if [[ -s "king-second-$core.jsonl" && -z ${used[$core]:-} ]];then
        used[$core]=1
        echo "Running color $color on core $core"
        taskset -c "$core" python3 start.py "$NW/guard" "$SF" guard "$color" 3000 > "$NW/extra-$color.txt" &
        pids+=($!)
        break 2
      fi
    done
    sleep 4
  done
done
for pid in "${pids[@]}";do wait "$pid";done
cat "$NW/extra-"{0,1}.txt > longer/guard-start.jsonl
python3 standard.py guard longer
node standard.mjs guard longer
