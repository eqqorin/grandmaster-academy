#!/usr/bin/env bash
set -euo pipefail
V=$(realpath "${1:?empty scratch folder}")
L=$(dirname "$(realpath "$0")")
export CARGO_NET_OFFLINE=true PYTHONDONTWRITEBYTECODE=1
unset RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR
for which in order value combined; do
    python3 "$L/prepare.py" "$V" "$which"
    p="$V/$which/shelter"
    cargo test --locked --manifest-path "$p/Cargo.toml" > "$V/$which/tests.log" 2>&1 || { tail -28 "$V/$which/tests.log";exit 1; }
    RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$p/Cargo.toml" --bin uci
    cp "$p/target/release/uci" "$V/$which-uci"
    sha256sum "$V/$which-uci"
    python3 "$L/probe.py" "$V/$which-uci" > "$V/$which.json"
done
