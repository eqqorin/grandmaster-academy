#!/usr/bin/env bash
# All source edits below are to scratch trees recreated from the pinned revision.
set -euo pipefail
A=engine-core/experiments/approach
D=$(realpath "${1:?empty scratch directory}")
export CARGO_NET_OFFLINE=true
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR RUSTFLAGS
for label in control threefold trace detail alone guard reply; do
    python3 "$A/prepare.py" "$D" "$label"
    RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --manifest-path "$D/$label/Cargo.toml" --bin uci
    cp "$D/$label/target/release/uci" "$D/$label-uci"
    sha256sum "$D/$label/src/search.rs" "$D/$label-uci"
done
for label in trace detail; do
    printf 'position fen 6k1/8/6p1/3q1pK1/3P2PP/1p2Br2/1P6/8 w - - 0 37\ngo nodes 222272\n' |
        "$D/$label-uci" > "$D/$label.out" 2> "$D/$label.log"
done
# A known variation in the initial experiment. Only accept the specific failure.
if cargo test --locked --manifest-path "$D/alone/Cargo.toml" > "$D/initial.log" 2>&1; then
    echo 'The original exact-line failure did not reproduce' >&2
    exit 1
fi
grep -F 'test mate_in_two_and_signed_distance_for_defender ... FAILED' "$D/initial.log"
grep -F 'left: Some("f6f7")' "$D/initial.log"
grep -F 'right: Some("f1g1")' "$D/initial.log"
grep -F 'test result: FAILED. 6 passed; 1 failed;' "$D/initial.log"
cargo test --locked --manifest-path "$D/reply/Cargo.toml"
for label in alone reply; do
    cargo build --release --locked --manifest-path "$D/$label/Cargo.toml" --target wasm32-unknown-unknown --lib
    mkdir -p "$D/$label-web/wasm"
    cp src/engine/sharedTable.js "$D/$label-web/"
    echo '{"type":"module"}' > "$D/$label-web/package.json"
    wasm-bindgen "$D/$label/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$D/$label-web/wasm"
    node engine-core/scripts/browser_parity.mjs "$D/$label-uci" "$D/$label-web/wasm" 10000
done
for label in alone guard reply; do
    baseline=control
    if [ "$label" = guard ]; then baseline=threefold; fi
    for n in 10000 20000; do
        python3 "$A/../center/retest.py" "$D/$baseline-uci" "$D/$label-uci" --nodes "$n" > "$D/$label-$n.json"
    done
done
python3 "$A/sample.py" "$D/control-uci" "$D/alone-uci" "$D/threefold-uci" "$D/guard-uci" > "$D/sample.json"
python3 "$A/sample.py" "$D/reply-uci" > "$D/second.json"
