#!/usr/bin/env bash
set -euCo pipefail
w=$(realpath "${1:?scratch}")
p="$w/cut/trial"
mkdir -p "$w/cut"
mkdir "$p"
cp -r "$w"/trial/{book,net,src,tests,weights,examples,Cargo.toml,Cargo.lock,kpk_gen.rs,kppk_gen.rs,build.rs,draws.bin} "$p/"
export CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
cd "$p"
python3 - <<'PY'
from pathlib import Path
f=Path("src/search.rs")
s=f.read_text()
before="""
        if crate::hold::drawn(b) {
            return 0;
        }"""
anchor='        if ply > 0 && self.null_floor.is_none() {'
assert s.count(before)==s.count(anchor)==1
f.write_text(s.replace(before,'').replace(anchor,anchor+'''
            if crate::hold::drawn(b) {
                return Some(0);
            }'''))
PY
cargo build --locked --release --bin uci
sha256sum target/release/uci
