#!/usr/bin/env bash
set -euo pipefail
work=$(realpath "${1:?scratch folder}")
trial=${2:?trial}
H=$(dirname "$(realpath "$0")")
export CARGO_NET_OFFLINE=true PYTHONDONTWRITEBYTECODE=1 CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR GMA_NNUE_FILE GMA_RESIDUAL_FILE RUSTFLAGS
python3 "$H/prepare.py" "$work" "$trial"
base="$work/$trial"
crate="$base/combined/shelter"
cargo test --locked --manifest-path "$crate/Cargo.toml" > "$base/tests.log" 2>&1 || { tail -30 "$base/tests.log";exit 1; }
grep 'test result:' "$base/tests.log"
cargo clippy --locked --manifest-path "$crate/Cargo.toml" --all-targets -- -D warnings
RUSTFLAGS='-C target-cpu=native' cargo build --locked --manifest-path "$crate/Cargo.toml" --release --bin uci
cp "$crate/target/release/uci" "$work/$trial-uci"
sha256sum "$work/$trial-uci"
