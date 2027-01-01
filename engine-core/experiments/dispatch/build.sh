#!/usr/bin/env bash
set -euo pipefail
H=$(dirname "$(realpath "$0")")
src=$(realpath "${1:?emergency crate}")
W=$(realpath "${2:?empty work directory}")
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=3 PYTHONDONTWRITEBYTECODE=1
unset RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR
for name in spawn worker buffer; do
  python3 "$H/prepare.py" "$src" "$W" "$name"
  d="$W/$name"
  rustfmt --edition 2021 --config skip_children=true "$d"/{src/bin/uci.rs,src/search.rs,src/tt.rs,tests/uci.rs}
  cargo clippy --locked --manifest-path "$d/Cargo.toml" --all-targets -- -D warnings
  timeout 180 cargo test --locked --manifest-path "$d/Cargo.toml" > "$W/$name.log" 2>&1 || { tail -36 "$W/$name.log";exit 1; }
  grep 'test result: ok' "$W/$name.log" | awk '{total += $4} END {print total " tests passed"; if(total != 71) exit 1}'
  RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --manifest-path "$d/Cargo.toml" --bin uci
  sha256sum "$d/target/release/uci"
done
