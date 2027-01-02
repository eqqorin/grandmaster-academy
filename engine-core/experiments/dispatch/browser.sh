#!/usr/bin/env bash
set -euo pipefail
W=$(realpath "${1:?scratch directory}")
H=$(dirname "$(realpath "$0")")
export CARGO_NET_OFFLINE=true
unset RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR
p="$W/buffer"
cargo build --locked --release --lib --manifest-path "$p/Cargo.toml" --target wasm32-unknown-unknown
mkdir "$W/web"
cp src/engine/sharedTable.js "$W/web/"
echo '{"type":"module"}' > "$W/web/package.json"
wasm-bindgen "$p/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$W/web/wasm"
node engine-core/scripts/browser_parity.mjs "$p/target/release/uci" "$W/web/wasm" 10000 | tee "$W/parity.txt"
cmp "$H/../escapes/parity.txt" "$W/parity.txt"
sha256sum "$W/web/wasm/gma_engine_bg.wasm"
