set -euo pipefail
cd "$ND"
python3 - "$NW/tempo" <<'PY'
from start import *
hashes=json.loads((here/'guard-builds.json').read_text())
hashes['tempo']=digest(Path(sys.argv[1]))
(here/'tempo/builds.json').write_text(json.dumps(hashes,indent=2)+'\n')
PY
pids=()
for color in 0 1;do
  core=$((color==0?2:7))
  taskset -c "$core" python3 start.py "$NW/tempo" "$SF" tempo "$color" > "$NW/tempo-$color.txt" &
  pids+=($!)
done
for pid in "${pids[@]}";do wait "$pid";done
cat "$NW/tempo-"{0,1}.txt > tempo/tempo-start.jsonl
python3 standard.py tempo
node standard.mjs tempo
