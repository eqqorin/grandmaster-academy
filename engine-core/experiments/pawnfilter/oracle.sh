#!/usr/bin/env bash
set -euCo pipefail
export PYTHONDONTWRITEBYTECODE=1 CARGO_BUILD_JOBS=2 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_NET_OFFLINE=true CARGO_INCREMENTAL=0
unset GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR RUSTFLAGS
E=$(dirname "$(realpath "$0")")
D=$(realpath "${1:?scratch directory}")
export SYZYGY_DIR=$(realpath "${2:?WDL directory}")
(
    cd "$SYZYGY_DIR"
    sha256sum -c "$E/../passers/syzygy.sha256"
    sha256sum -c "$E/../firstpass/promotions.sha256"
)
python3 "$E/oracle.py" "$D"
args=(--locked --manifest-path "$D/oracle/Cargo.toml")
test -f "$D/promotion/check/libreprobe.a"
export RUSTFLAGS="-L native=$D/promotion/check -l static=reprobe -C target-cpu=native"
cargo clippy "${args[@]}" --lib --bin uci -- -D warnings
cargo test "${args[@]}" --lib draw_probe_is_material_limited -- --test-threads=1
cargo build "${args[@]}" --release --bin uci
python3 "$E/draws.py" "$D" > "$D/draws.json"
cp -n "$D/draws.json" "$E/"
python3 "$E/draws.py" --audit > "$D/diagnosis.json"
cp -n "$D/diagnosis.json" "$E/"
head -27 "$D/diagnosis.json"
