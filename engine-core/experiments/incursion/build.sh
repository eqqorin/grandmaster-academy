#!/usr/bin/env bash
set -euo pipefail
D=$(realpath "${1:?scratch root}")
E="$D/research"
base=37430a45a6af3b0a1eb293660ab2ad6ee739dce0
export CARGO_NET_OFFLINE=true
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR
test ! -d "$D/trial"
mkdir "$D/trial"
git archive "$base" -- engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} | tar -x -C "$D/trial" --strip-components=1
echo "b28fbc7812ed47422d0b409e9d253600fa84bb45d20d61981ad269d319420d81  $D/trial/src/eval.rs" | sha256sum --check
sha256sum "$E"/{PLAN.md,incursion.rs,eval.patch}
patch --fuzz=0 --batch -p1 -d "$D/trial" < "$E/eval.patch"
cp "$E/incursion.rs" "$D/trial/src/eval/"
cargo test --locked --manifest-path "$D/trial/Cargo.toml" --lib
RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$D/trial/Cargo.toml" --bin uci --bin eval_probe
cp "$D/trial/target/release/uci" "$D/trial-uci"
sha256sum "$D/trial-uci" "$D/trial/target/release/eval_probe"
cargo test --locked --manifest-path "$D/trial/Cargo.toml"
cargo build --release --locked --manifest-path "$D/trial/Cargo.toml" --target wasm32-unknown-unknown --lib
mkdir -p "$D/web/wasm"
cp src/engine/sharedTable.js "$D/web/"
echo '{"type":"module"}' > "$D/web/package.json"
wasm-bindgen "$D/trial/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$D/web/wasm"
node engine-core/scripts/browser_parity.mjs "$D/trial-uci" "$D/web/wasm" 10000
