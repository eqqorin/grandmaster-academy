#!/usr/bin/env bash
set -euo pipefail
D=${1:?empty scratch directory}
F=${2:?Fathom checkout}
T=${3:?local Syzygy directory}
E="$PWD/engine-core/experiments/continuation"
test "$(git -C "$F" rev-parse HEAD)" = c9c6fef0dddc05d2e242c183acf5833149ab676d
git -C "$F" diff --quiet HEAD -- src
(cd "$T" && sha256sum --check "$E/../passers/syzygy.sha256")
test ! -e "$D/separated"
gcc -std=c11 -Wall -Wextra -Werror -O3 -I"$F/src" -c "$E/separated.c" -o "$D/separated.o"
gcc -O3 -std=gnu11 -pthread -I"$F/src" "$F/src/tbprobe.c" "$D/separated.o" -o "$D/separated"
for k in 1 2 3;do
    test ! -e "$D/$k.bin"
    "$D/separated" "$T" "$k" > "$D/$k.bin" 2> "$D/$k.log"
    cat "$D/$k.log"
    sha256sum "$D/$k.bin"
done
