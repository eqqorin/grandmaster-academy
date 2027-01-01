set -euo pipefail
name=$1
cd "$T/$2"
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo build --locked --release --lib --target wasm32-unknown-unknown
wasm-bindgen target/wasm32-unknown-unknown/release/gma_engine.wasm --target web --no-typescript --out-dir "$T/$name-wasm"
cp "$SITE/src/engine/"{sharedTable.js,package.json} "$T/"
sha256sum "$T/$name-wasm/gma_engine_bg.wasm"
