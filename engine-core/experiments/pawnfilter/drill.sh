#!/usr/bin/env bash
set -euCo pipefail
export PYTHONDONTWRITEBYTECODE=1 CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2 CARGO_INCREMENTAL=0
unset RUSTFLAGS GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR
e=$(dirname "$(realpath "$0")")
work=$(realpath "${1:?scratch}")
fathom=$(realpath "${2:?Fathom}")
tables=$(realpath "${3:?Syzygy directory}")
base=$(realpath "${4:?firstpass workspace}")
(
    cd "$tables"
    sha256sum -c "$e/../passers/syzygy.sha256"
    sha256sum -c "$e/../firstpass/promotions.sha256"
)
case "${5:?phase}" in
    enumerate)
        for job in --build --generate; do
            python3 "$e/promotion.py" "$work/promotion" "$fathom" "$tables" "$job"
        done
        python3 "$e/promotion.py" "$work/promotion" "$fathom" "$tables" --audit > "$e/keys.json"
        ;;
    verify)
        python3 "$e/../levers/legals.py" "$work/promotion" "$fathom" "$tables" "$work/masks" "$e/keys.json" > "$e/masks.json"
        ;;
    evaluate)
        python3 "$e/solve.py" --answers "$work" "$base/scanner/target/release" > "$e/answers.json"
        ;;
    sample)
        bin="$base/trial/target/release"
        python3 "$e/solve.py" --sample "$bin/budget" "$bin/uci" > "$e/sample.json"
        python3 "$e/solve.py" --audit > "$e/outcomes.json"
        ;;
    *) exit 1;;
esac
