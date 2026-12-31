#!/usr/bin/env bash
# Isolated development build. Run from the checkout root with cached dependencies.
set -euo pipefail
E=engine-core/experiments/scouts
D=${1:?Supply a fresh scratch directory}
CONTROL=${2:?Supply default executable}
echo "4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8  $CONTROL" | sha256sum --check
echo "bca3835360f06375f026e263019efdb26c1e61f71a51cde542af6dec56ea1fa0  $E/PLAN.md" | sha256sum --check
test ! -e "$D/trial"
test ! -e "$D/clean-uci"
cp "$CONTROL" "$D/clean-uci"
S=engine-core/scripts
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR
export CARGO_NET_OFFLINE=true
test "$(git hash-object engine-core/src/search.rs)" = 2b0e79b9cfdc011f11c41fa7d38c4e02b970ce70
sha256sum "$E/PLAN.md" "$E/scouts.rs" "$E/search.patch"
for variant in trial; do
    mkdir "$D/$variant"
    cp -R engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} "$D/$variant/"
    if [ "$variant" = trial ]; then
        patch --batch --fuzz=0 -p1 -d "$D/trial" < "$E/search.patch"
        cp "$E/scouts.rs" "$D/trial/src/search/"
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
python3 "$E/depth.py" "$D/clean-uci" "$D/trial-uci" > "$D/depth.json"
