#!/usr/bin/env bash
set -euo pipefail
W=$(realpath "${1:?dispatch directory}")
J=$(dirname "$(realpath "$0")")
d="$W/defending"
mkdir "$d"
cp -r "$W/mate"/{Cargo.toml,Cargo.lock,build.rs,kpk_gen.rs,src,book,tests,net,weights} "$d/"
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=3
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
python3 - "$d" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1])/'src/search.rs'
s=p.read_text()
a='''// Preserve late, quiet refutations of a short mate.
                let reduce = if depth >= 3
                    && alpha.abs() < MATE_BOUND'''
b='''// Alpha is relative to this node. Keep full depth only for bounds
                // indicating mate against the root player, including at odd plies.
                let root_bound = if ply & 1 == 0 { alpha } else { -alpha };
                let reduce = if depth >= 3
                    && root_bound > -MATE_BOUND'''
assert s.count(a)==1
p.write_text(s.replace(a,b))
PY
cargo clippy --locked --manifest-path "$d/Cargo.toml" --all-targets -- -D warnings
RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --manifest-path "$d/Cargo.toml" --bin uci
sha256sum "$d/target/release/uci" "$d/src/search.rs"
