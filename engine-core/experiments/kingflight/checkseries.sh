set -euo pipefail
cd "$ND"
for m in king reply guard;do
 python3 standard.py "$m"
 node standard.mjs "$m"
done
python3 verify.py "$SF" "$NW"
chosen=$(python3 selection.py)
for tag in {direct,king,reply}-{fast,long}-{0..3} {king,reply}-parent "$chosen"-{confirm,second}-{0..7};do
 node replay.mjs "$tag" > "$NW/$tag-replay.json"
done
python3 results.py "$NW" > "$NW/results.json"
python3 timecheck.py | cmp - clocks.json
cmp "$NW/results.json" results.json
python3 standard.py guard longer
node standard.mjs guard longer
python3 standard.py tempo
node standard.mjs tempo
python3 progress.py | cmp - progress.json
python3 allgames.py | cmp - allgames.json
