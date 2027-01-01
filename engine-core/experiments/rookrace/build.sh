#!/usr/bin/env bash
set -euo pipefail
src=$(dirname "$(realpath "$0")")
parent=$(realpath "${1:?defending source}")
work=$(realpath "${2:?scratch directory}")
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2 PYTHONDONTWRITEBYTECODE=1
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
args=(--locked --manifest-path "$work/trial/Cargo.toml")
if [ ! -e "$work/trial" ]; then
    python3 "$src/materialize.py" "$parent" "$work/trial" --test
    status=0
    cargo test "${args[@]}" --lib discount_a_drawn_rook_conversion > "$work/red.log" 2>&1 || status=$?
    test "$status" = 101
fi
grep -q 'rook side estimate 382' "$work/red.log"
python3 "$src/materialize.py" "$parent" "$work/trial" --apply
cargo clippy "${args[@]}" --all-targets -- -D warnings
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci --bin eval_probe
cargo test "${args[@]}" -- --test-threads=2
