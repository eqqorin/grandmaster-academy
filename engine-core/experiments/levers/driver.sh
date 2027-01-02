#!/usr/bin/env bash
set -euo pipefail
P=$(dirname "$(realpath "$0")")
Z=$(realpath "${1:?levers scratch directory}")
d="$Z/continuation"
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR GMA_NNUE_FILE GMA_RESIDUAL_FILE RUSTFLAGS
python3 -B "$P/driver.py" "$Z/rescue" "$d"
args=(--locked --manifest-path "$d/Cargo.toml")
if cargo test "${args[@]}" --bin uci continuation_tests > "$d/red.log" 2>&1; then exit 1; fi
grep -F '0 passed; 2 failed' "$d/red.log"
sed -i 's/let prior = self.next.take().filter(|_| false);/let prior = self.next.take();/' "$d/src/bin/continuation.inc"
cargo clippy "${args[@]}" --all-targets -- -D warnings
cargo test "${args[@]}" -- --test-threads=2
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci
sha256sum "$d/target/release/uci" "$d/src/bin/"{uci.rs,continuation.inc,continuations.tsv}
