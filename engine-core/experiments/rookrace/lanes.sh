#!/usr/bin/env bash
set -euo pipefail
src=$(dirname "$(realpath "$0")")
parent=$(realpath "${1:?parent}")
scratch=$(realpath "${2:?empty scratch}")
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2 CARGO_PROFILE_TEST_DEBUG=0 CARGO_INCREMENTAL=0
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
p="$scratch/trial"
python3 -B "$src/lanes.py" "$parent" "$p"
args=(--locked --manifest-path "$p/Cargo.toml")
cargo clippy "${args[@]}" --all-targets -- -D warnings
cargo test "${args[@]}" -- --test-threads=2
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci
sha256sum "$p/src/movegen.rs" "$p/target/release/uci"
bash "$src/parity.sh" "$scratch" trial
