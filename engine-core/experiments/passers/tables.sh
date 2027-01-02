#!/usr/bin/env bash
# Offline follow-up only. Requires the external Fathom checkout and the 12 WDL files.
set -euo pipefail
D=${1:?Supply the build directory with the syzygy subdirectory}
F=${2:?Supply the Fathom checkout}
E="$PWD/engine-core/experiments/passers"
test "$(git -C "$F" rev-parse HEAD)" = c9c6fef0dddc05d2e242c183acf5833149ab676d
git -C "$F" diff --quiet HEAD -- src
(cd "$D/syzygy" && sha256sum --check "$E/syzygy.sha256")
gcc -std=c11 -Wall -Wextra -O3 -I"$F/src" -c "$E/outcome.c" -o "$D/outcome.o"
gcc -O3 -std=gnu11 -pthread -I"$F/src" "$F/src/tbprobe.c" "$D/outcome.o" -o "$D/outcome"
for k in 1 2 3; do
    "$D/outcome" "$D/syzygy" < "$D/$k.bin" > "$D/$k.wdl"
done
python3 "$E/tablecheck.py" "$D" > "$D/tablecheck.json"
cmp "$D/tablecheck.json" "$E/tablecheck.json"
python3 "$E/only.py" "$D" > "$D/only.json"
