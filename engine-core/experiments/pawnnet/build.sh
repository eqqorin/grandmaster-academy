#!/usr/bin/env bash
set -euo pipefail
src=$(dirname "$(realpath "$0")")
parent=$(realpath "${1:?defending source}")
work=$(realpath "${2:?scratch directory}")
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2 PYTHONDONTWRITEBYTECODE=1
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
python3 "$src/materialize.py" "$parent" "$work"
args=(--locked --manifest-path "$work/trial/Cargo.toml")
cargo clippy "${args[@]}" --all-targets -- -D warnings
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci --bin eval_probe
cargo test "${args[@]}" -- --test-threads=2
