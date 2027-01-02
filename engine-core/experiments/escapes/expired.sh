#!/usr/bin/env bash
set -euo pipefail
Y=$(realpath "${1:?trial workspace}")
H=$(dirname "$(realpath "$0")")
name=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["selected"])' "$H/screen.json")
case "$name" in both|order|value) ;; *) exit 1;; esac
src="$Y/$name/combined/shelter"
dest="$Y/deadline"
mkdir "$dest"
cp -r "$src"/{Cargo.toml,Cargo.lock,src,build.rs,kpk_gen.rs,book,weights,net} "$dest/"
cp "$H/expired.rs" "$dest/src/bin/expired.rs"
export CARGO_NET_OFFLINE=true
unset GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR
RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --manifest-path "$dest/Cargo.toml" --bin expired
sha256sum "$dest/src/search.rs" "$dest/target/release/expired"
