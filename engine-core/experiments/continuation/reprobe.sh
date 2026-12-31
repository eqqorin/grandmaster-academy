#!/usr/bin/env bash
set -euo pipefail
D=$(realpath "${1:?source records}")
F=$(realpath "${2:?Fathom checkout}")
export SYZYGY_DIR=$(realpath "${3:?tablebase directory}")
E="$PWD/engine-core/experiments/continuation"
test "$(git -C "$F" rev-parse HEAD)" = c9c6fef0dddc05d2e242c183acf5833149ab676d
git -C "$F" diff --quiet HEAD -- src
(cd "$SYZYGY_DIR" && sha256sum --check "$E/../passers/syzygy.sha256")
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR
mkdir "$D/check"
git archive b843921af402cffd7a3b581538f669e7ad6ab7a0 -- \
    engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} |
    tar -x -C "$D/check" --strip-components=1
cp "$E/reprobe.rs" "$D/check/src/"
echo 'pub mod reprobe;' >> "$D/check/src/lib.rs"
echo 'fn main() -> std::io::Result<()> {gma_engine::reprobe::run()}' > "$D/check/src/bin/reprobe.rs"
gcc -std=c11 -Wall -Wextra -Werror -O3 -I"$F/src" -c "$E/reprobe.c" -o "$D/check/probe.o"
gcc -O3 -std=gnu11 -pthread -I"$F/src" -c "$F/src/tbprobe.c" -o "$D/check/table.o"
ar rcs "$D/check/libreprobe.a" "$D/check/probe.o" "$D/check/table.o"
RUSTFLAGS="-L native=$D/check -l static=reprobe" cargo build --offline --locked --release \
    --manifest-path "$D/check/Cargo.toml" --bin reprobe
