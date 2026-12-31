#!/usr/bin/env bash
# Make a separate offline experimental engine without changing the live core.
set -euo pipefail
D=${1:?pass an empty temporary directory}
X=engine-core/experiments/center
test -d "$D" && test ! -e "$D/Cargo.toml" && test ! -e "$D/src" || exit 2
unset GMA_RESIDUAL_FILE GMA_NNUE_FILE RUSTFLAGS CARGO_TARGET_DIR
echo "b28fbc7812ed47422d0b409e9d253600fa84bb45d20d61981ad269d319420d81  engine-core/src/eval.rs" | sha256sum --check
cp -r engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} "$D/"
cp "$X/center.rs" "$D/src/eval/center.rs"
patch --batch --fuzz=0 -d "$D" -p1 < "$X/central.patch"
RUSTFLAGS='-C target-cpu=native' cargo build --locked --manifest-path "$D/Cargo.toml" --release --bin uci
