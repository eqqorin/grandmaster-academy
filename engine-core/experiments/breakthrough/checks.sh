set -euo pipefail
name=$1
cd "$HW/$2"
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo build --locked --release --lib --target wasm32-unknown-unknown
wasm-bindgen target/wasm32-unknown-unknown/release/gma_engine.wasm --target web --no-typescript --out-dir "$HW/$name-wasm"
cp "$SITE/src/engine/"{sharedTable.js,package.json} "$HW/"
sha256sum "$HW/$name-wasm/gma_engine_bg.wasm"
cd "$HN/../.."
node scripts/browser_parity.mjs "$HW/$name" "$HW/$name-wasm" 10000
