#!/usr/bin/env bash
set -euo pipefail
P=$(dirname "$(realpath "$0")")
old=$(realpath "${1:?parent source}")
scratch=$(realpath "${2:?scratch directory}")
tag=${3:?variant}
d="$scratch/$tag"
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
python3 "$P/construct.py" "$old" "$scratch" "$tag"
args=(--locked --manifest-path "$d/Cargo.toml")
if [ "$tag" = red ]; then
    cargo test "${args[@]}" --lib mirror_
    exit 1
fi
cargo clippy "${args[@]}" --all-targets -- -D warnings
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci
cargo test "${args[@]}" -- --test-threads=2
sha256sum "$d/target/release/uci" "$d/src/"{search,escapes,movegen}.rs
