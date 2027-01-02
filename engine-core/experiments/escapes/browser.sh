#!/usr/bin/env bash
set -euo pipefail
V=$(realpath "${1:?scratch folder}")
H=$(dirname "$(realpath "$0")")
export CARGO_NET_OFFLINE=true PYTHONDONTWRITEBYTECODE=1
unset RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR
python3 "$H/rank.py" "$V" | cmp - "$V/comparison.json"
name=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["selected"])' "$V/comparison.json")
case "$name" in order|value|both) ;; *) exit 1;; esac
p="$V/$name/combined/shelter"
cargo build --locked --release --lib --manifest-path "$p/Cargo.toml" --target wasm32-unknown-unknown
mkdir "$V/web"
cp src/engine/sharedTable.js "$V/web/"
echo '{"type":"module"}' > "$V/web/package.json"
wasm-bindgen "$p/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$V/web/wasm"
node engine-core/scripts/browser_parity.mjs "$V/$name-uci" "$V/web/wasm" 10000 | tee "$V/parity.txt"
sha256sum "$V/web/wasm/gma_engine_bg.wasm" "$V/$name-uci"
