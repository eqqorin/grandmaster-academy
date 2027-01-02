#!/usr/bin/env bash
set -euCo pipefail
export CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
p=$(realpath "${1:?isolated build}")
cargo build --locked --release --manifest-path "$p/Cargo.toml" --bin uci
sha256sum "$p/target/release/uci"
cargo build --locked --release --lib --manifest-path "$p/Cargo.toml" --target wasm32-unknown-unknown
mkdir "$p/wasmcheck"
cp src/engine/sharedTable.js "$p/wasmcheck/"
echo '{"type":"module"}' > "$p/wasmcheck/package.json"
wasm-bindgen "$p/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$p/wasmcheck/wasm"
sha256sum "$p/wasmcheck/wasm/gma_engine_bg.wasm"
