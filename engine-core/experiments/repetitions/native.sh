#!/usr/bin/env bash
# Native build for games and browser parity. Run after the regression screen.
set -euo pipefail
R=engine-core/experiments/repetitions
D=$(realpath "${1:?scratch directory}")
export CARGO_NET_OFFLINE=true
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR RUSTFLAGS
mkdir "$D/trial"
git archive 20646951ddd6c52a4b25a7c3a595b8c846b40654 -- engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} | tar -x -C "$D/trial" --strip-components=1
echo "4c2df4a12b370f5d7883d276dc71163c63a3b010e4becb9bfd1b06fb1ac226cf  $D/trial/src/search.rs" | sha256sum --check
for p in search expectations; do
    patch --fuzz=0 --batch -p1 -d "$D/trial" < "$R/$p.patch"
done
cp "$R/repeats.rs" "$D/trial/src/search/"
cargo build --release --locked --manifest-path "$D/trial/Cargo.toml" --target wasm32-unknown-unknown --lib
mkdir -p "$D/web/wasm"
cp src/engine/sharedTable.js "$D/web/"
echo '{"type":"module"}' > "$D/web/package.json"
wasm-bindgen "$D/trial/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$D/web/wasm"
RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$D/trial/Cargo.toml" --bin uci
cp "$D/trial/target/release/uci" "$D/trial-uci"
sha256sum "$D/trial-uci" "$D/web/wasm/"*.wasm
node engine-core/scripts/browser_parity.mjs "$D/trial-uci" "$D/web/wasm" 10000
