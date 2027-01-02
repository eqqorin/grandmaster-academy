#!/usr/bin/env bash
# Isolated development build. Run from the checkout root with cached dependencies.
set -euo pipefail
E=engine-core/experiments/continuation
D=${1:?Supply a fresh scratch directory}
S=engine-core/scripts
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR
export CARGO_NET_OFFLINE=true
test "$(git hash-object engine-core/src/search.rs)" = 2b0e79b9cfdc011f11c41fa7d38c4e02b970ce70
sha256sum "$E/PLAN.md" "$E/continuation.rs" "$E/search.patch"
node "$E/contexts.mjs" > "$D/contexts.json"
for variant in clean trial; do
    mkdir "$D/$variant"
    cp -R engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} "$D/$variant/"
    if [ "$variant" = trial ]; then
        patch --batch --fuzz=0 -p1 -d "$D/trial" < "$E/search.patch"
        cp "$E/continuation.rs" "$D/trial/src/search/"
    fi
    RUSTFLAGS='-C target-cpu=native' cargo build --release --locked \
        --manifest-path "$D/$variant/Cargo.toml" --bin uci
    cp "$D/$variant/target/release/uci" "$D/$variant-uci"
done
sha256sum "$D/"*-uci
cargo test --release --locked --manifest-path "$D/trial/Cargo.toml"
cargo build --release --locked --manifest-path "$D/trial/Cargo.toml" --target wasm32-unknown-unknown --lib
mkdir -p "$D/web/wasm"
cp src/engine/sharedTable.js "$D/web/"
echo '{"type":"module"}' > "$D/web/package.json"
wasm-bindgen "$D/trial/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$D/web/wasm"
node "$S/browser_parity.mjs" "$D/trial-uci" "$D/web/wasm" 10000
for n in 10000 20000; do
    python3 "$E/../center/retest.py" "$D/clean-uci" "$D/trial-uci" --nodes "$n" > "$D/test-$n.json"
done
