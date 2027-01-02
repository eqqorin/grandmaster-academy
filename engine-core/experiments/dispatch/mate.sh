#!/usr/bin/env bash
set -euo pipefail
W=$(realpath "${1:?dispatch working directory}")
J=$(dirname "$(realpath "$0")")
d="$W/mate"
mkdir "$d"
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=3
unset CARGO_TARGET_DIR RUSTFLAGS GMA_NNUE_FILE GMA_RESIDUAL_FILE
cp -r "$W/buffer"/{Cargo.toml,Cargo.lock,build.rs,kpk_gen.rs,tests,src,book,weights,net} "$d/"
cp "$J/defensive_mate.rs" "$d/tests/defensive_mate.rs"
if cargo test --locked --manifest-path "$d/Cargo.toml" --test defensive_mate > "$W/before.log" 2>&1; then
  echo 'The original missed defense was not reproduced' >&2
  exit 1
fi
grep 'shorter forced mate after d3f1' "$W/before.log"
python3 -B - "$d" "$J" <<'PY'
import hashlib,json,sys
from pathlib import Path
d,j=map(Path,sys.argv[1:])
p=d/'src/search.rs'
assert hashlib.sha256(p.read_bytes()).hexdigest()==json.loads((j/'screen.json').read_text())['tests']['buffer']['sources']['search.rs']
old='let reduce = if depth >= 3\n                    && legal > 3'
new='''// Preserve late, quiet refutations of a short mate.
                let reduce = if depth >= 3
                    && alpha.abs() < MATE_BOUND
                    && legal > 3'''
s=p.read_text()
assert s.count(old)==1
p.write_text(s.replace(old,new))
PY
cargo test --locked --manifest-path "$d/Cargo.toml" --test defensive_mate
