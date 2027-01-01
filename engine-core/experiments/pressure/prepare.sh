#!/usr/bin/env bash
set -euCo pipefail
export CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2 PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
AW=$(realpath "${1:?workspace}")
SITE=92412f5862a96fa187380917cc1b98ac3d91fd33
S2=ce4ad518b31d655e5179b7bc55e16f93160ecd29
K="$AW/side/engine-core/experiments/kingnet"
mkdir "$AW/side" "$AW/trial"
git archive "$S2" -- engine-core/{experiments/{kingnet,initiative},scripts} |tar xf - -C "$AW/side"
git archive "$SITE" -- engine-core/{build.rs,kpk_gen.rs,kppk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src} |tar xf - --strip-components=1 -C "$AW/trial"
(
 cd "$AW/trial"
 patch -p1 < "$K/net.patch"
 python3 "$K/probe.py"
 cargo build --locked --release --bin signals
)
python3 "$K/prepare.py" engine-core/data "$AW" > "$AW/corpus.json"
cmp "$K/corpus.json" "$AW/corpus.json"
tail -13 "$AW/corpus.json"
