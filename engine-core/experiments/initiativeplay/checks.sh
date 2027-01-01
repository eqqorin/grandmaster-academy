set -euo pipefail
name=$1
cd "$V/$2"
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo build --locked --release --lib --target wasm32-unknown-unknown
wasm-bindgen target/wasm32-unknown-unknown/release/gma_engine.wasm --target web --no-typescript --out-dir "$V/$name-wasm"
cp "$SITE/src/engine/"{sharedTable.js,package.json} "$V/"
sha256sum "$V/$name-wasm/gma_engine_bg.wasm"
cd "$BZ/../.."
node scripts/browser_parity.mjs "$V/$name" "$V/$name-wasm" 10000
