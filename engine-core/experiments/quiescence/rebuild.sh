#!/usr/bin/env bash
# Run from the repository root. Use temporary directories and cached dependencies.
set -euo pipefail
E=engine-core/experiments/quiescence
S=engine-core/scripts
D=$(mktemp -d)
echo "Output directory $D"
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR
export CARGO_NET_OFFLINE=true
echo "fcd68f84d8f9cd42ae3ab21b7b0ebbe2c05c79f6cd9317224736b802521e0dcb  $E/PLAN.md" | sha256sum --check
for variant in clean trial; do
    mkdir "$D/$variant"
    git archive 69d4e243b0806728cbe790ed33d3de896df5ba12 -- \
        engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} |
        tar -x -C "$D/$variant" --strip-components=1
    if [[ "$variant" = trial ]]; then
        cp "$E/horizon.rs" "$D/trial/src/search/"
        patch --batch --fuzz=0 -d "$D/trial" -p1 < "$E/horizon.patch"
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
taskset -c 3 python3 "$E/fixed.py" "$D/clean-uci" "$D/trial-uci" > "$D/fixed.json"
python3 "$E/../center/retest.py" "$D/clean-uci" "$D/trial-uci" --nodes 10000 > "$D/regular.json"
node "$S/browser_parity.mjs" "$D/trial-uci" "$D/web/wasm" 10000
