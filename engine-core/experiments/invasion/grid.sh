#!/usr/bin/env bash
set -euCo pipefail
here=$(dirname "$(realpath "$0")")
out=$(realpath "$1")
mkdir "$out"
git archive 4c55d7b3bc7375b594d9f7d9d00f334eeb09dc0b -- engine-core/src/{board.rs,make_move.rs,movegen.rs,movegen} |tar xf - --strip-components=2 -C "$out"
cp "$here/grid.rs" "$out/"
rustc --edition=2021 -O "$out/grid.rs" -o "$out/grid"
"$out/grid" > "$out/keys.txt" 2> "$out/progress.log"
tail -2 "$out/progress.log"
