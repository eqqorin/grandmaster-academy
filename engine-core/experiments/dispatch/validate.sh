#!/usr/bin/env bash
set -euo pipefail
W=$(realpath "${1:?dispatch directory}")
d="$W/mate"
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=3
unset CARGO_TARGET_DIR RUSTFLAGS GMA_NNUE_FILE GMA_RESIDUAL_FILE
cargo clippy --locked --manifest-path "$d/Cargo.toml" --all-targets -- -D warnings
timeout 200 cargo test --locked --manifest-path "$d/Cargo.toml" > "$W/guard.log" 2>&1 || { tail -30 "$W/guard.log";exit 1; }
grep 'test result: ok' "$W/guard.log" | awk '{total += $4} END {print total " tests passed"; if(total != 72) exit 1}'
RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --manifest-path "$d/Cargo.toml" --bin uci
sha256sum "$d/target/release/uci" "$d/src/search.rs"
