#!/usr/bin/env bash
set -euCo pipefail
export PYTHONDONTWRITEBYTECODE=1 CARGO_BUILD_JOBS=2 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_NET_OFFLINE=true CARGO_INCREMENTAL=0
unset GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR RUSTFLAGS
E=$(dirname "$(realpath "$0")")
P=$(realpath "${1:?firstpass crate}")
D=$(realpath "${2:?new capture scratch folder}")
python3 "$E/history.py" setup "$P" "$D"
args=(--locked --manifest-path "$D/trial/Cargo.toml")
if cargo test "${args[@]}" --lib capture_history > "$D/red.log" 2>&1; then
    exit 1
fi
python3 "$E/history.py" apply "$P" "$D"
{
    cargo clippy "${args[@]}" --all-targets -- -D warnings
    cargo test "${args[@]}" -- --test-threads=2
    RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci
    bash "$E/../rookrace/parity.sh" "$D" trial
} > "$D/build.log" 2>&1
grep -c ' \.\.\. ok$' "$D/build.log"
tail -4 "$D/build.log"
