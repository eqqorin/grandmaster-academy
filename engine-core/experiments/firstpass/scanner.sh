#!/usr/bin/env bash
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
p=$(dirname "$(realpath "$0")")
parent=$(realpath "${1:?parent}")
work=$(realpath "${2:?scratch directory}")
python3 "$p/tie.py" "$parent" "$work/scanner"
args=(--locked --manifest-path "$work/scanner/Cargo.toml" --bin scan --bin budget)
cargo clippy "${args[@]}" -- -D warnings
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release
