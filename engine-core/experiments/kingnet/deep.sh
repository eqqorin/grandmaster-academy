set -eu
taskset -c 6 python3 "$L/tactics.py" "$REL" direct 60000 > "$L/direct-deep.json" & a=$!
taskset -c 0 python3 "$L/tactics.py" "$T/net" net 60000 > "$L/net-deep.json" & b=$!
wait "$a";wait "$b"
head -c 309 "$L/direct-deep.json";echo;head -c 309 "$L/net-deep.json"
