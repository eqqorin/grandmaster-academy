#!/usr/bin/env bash
set -euCo pipefail
w=$(realpath "${1:?scratch}")
tables=$(realpath "${2:?Syzygy directory}")
e=$(dirname "$(realpath "$0")")
c="$w/capture"
export PYTHONDONTWRITEBYTECODE=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
python3 "$e/trade.py" "$c" --flags
opts=(-O3 -Wall -Wextra -Werror -std=c++17)
g++ "${opts[@]}" "$c/generate.cpp" -o "$c/generate"
g++ "${opts[@]}" "$c/validate.cpp" "$w/promotion/check/libreprobe.a" -lpthread -o "$c/validate"
"$c/generate" "$w/trial/kpk.bin" "$c/wins.bin"
sha256sum "$c/wins.bin"
SYZYGY_DIR="$tables" "$c/validate" "$c/wins.bin" | tee "$c/certificate.json"
python3 "$e/trade.py" "$c" --trial
(
    cd "$c/trial"
    cargo build --locked --release --bin uci
    sha256sum target/release/uci
)
