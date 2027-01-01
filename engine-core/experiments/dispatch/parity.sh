#!/usr/bin/env bash
set -euo pipefail
W=$(realpath "${1:?scratch directory}")
H=$(dirname "$(realpath "$0")")
export CARGO_NET_OFFLINE=true
unset RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR
case "${2:-mate}" in mate|defending) p="$W/${2:-mate}";; *) exit 1;; esac
cargo build --locked --release --lib --manifest-path "$p/Cargo.toml" --target wasm32-unknown-unknown
mkdir "$p/wasmcheck"
cp src/engine/sharedTable.js "$p/wasmcheck/"
echo '{"type":"module"}' > "$p/wasmcheck/package.json"
wasm-bindgen "$p/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$p/wasmcheck/wasm"
node engine-core/scripts/browser_parity.mjs "$p/target/release/uci" "$p/wasmcheck/wasm" 10000 | tee "$p/parity.txt"
cmp "$H/../escapes/parity.txt" "$p/parity.txt"
sha256sum "$p/wasmcheck/wasm/gma_engine_bg.wasm"
