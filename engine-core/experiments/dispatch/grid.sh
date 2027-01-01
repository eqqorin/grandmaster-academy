#!/usr/bin/env bash
set -euo pipefail
src=$(realpath "${1:?emergency crate}")
W=$(realpath "${2:?scratch directory}")
H=$(dirname "$(realpath "$0")")
d="$W/grid"
mkdir "$d"
cmp "$src/src/search/emergency.rs" "$H/../escapes/emergency.rs"
cp -r "$src"/{Cargo.lock,Cargo.toml,src,weights,build.rs,kpk_gen.rs,book,net} "$d/"
cp "$H/grid.rs" "$d/src/search/grid.rs"
cp "$H/scan.rs" "$d/src/bin/scan.rs"
printf '\npub mod grid;\n' >> "$d/src/search.rs"
unset CARGO_TARGET_DIR GMA_NNUE_FILE GMA_RESIDUAL_FILE
export RUSTFLAGS='-C target-cpu=native' CARGO_NET_OFFLINE=true
cargo clippy --locked --manifest-path "$d/Cargo.toml" --bin scan -- -D warnings
cargo build --locked --release --manifest-path "$d/Cargo.toml" --bin scan
