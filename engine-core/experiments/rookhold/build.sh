#!/usr/bin/env bash
set -euCo pipefail
e=$(dirname "$(realpath "$0")")
w=$(realpath "${1:?scratch}")
p="$w/trial"
export CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
(
    cd "$p"
    echo '6a71e5cdd0880aa96ef821dbe5d12b897e17abe0518bc8c87b0fdd099c743017  draws.bin' | sha256sum -c -
    test ! -e src/hold.rs
    cp "$e/hold.rs" src/
    printf '\nmod hold;\n' >> src/lib.rs
    python3 - <<'PY'
from pathlib import Path
f=Path('src/search.rs')
s=f.read_text()
anchor='    fn evaluate(&mut self, b: &Board) -> i32 {'
assert s.count(anchor)==1
f.write_text(s.replace(anchor,anchor+'''
        if crate::hold::drawn(b) {
            return 0;
        }'''))
PY
    cargo build --locked --release --bin uci
    sha256sum target/release/uci
)
