set -euo pipefail
cd "$ND"
for group in fast long second;do
  if [[ "$group" == second ]];then
    for i in {0..7};do until [[ -s "king-second-$i.jsonl" ]];do sleep 3;done;done
  fi
  python3 progress.py "$SF" "$group" > "$NW/sample-$group.txt"
  python3 -c 'import json,sys;print(json.dumps(list(map(json.loads,sys.stdin)),indent=2))' < "$NW/sample-$group.txt" > "sample-$group.json"
done
python3 progress.py > progress.json
