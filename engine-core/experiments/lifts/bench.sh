#!/usr/bin/env bash
set -euo pipefail
V=$(realpath "${1:?scratch folder}")
L=$(dirname "$(realpath "$0")")
export PYTHONDONTWRITEBYTECODE=1 CARGO_NET_OFFLINE=true
unset RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR
for name in default shelter order value combined; do
    case "$name" in
        default) player="$CONTROL";;
        shelter) player="$PARENT";;
        *) player="$V/$name-uci";;
    esac
    test ! -e "$V/bench-$name.json"
    python3 "$L/screen.py" "$player" > "$V/bench-$name.json" &
    pids+=("$!")
done
failed=0
for task in "${pids[@]}"; do wait "$task" || failed=1; done
test "$failed" = 0
python3 "$L/scores.py" "$V" | tee "$V/comparison.json"
