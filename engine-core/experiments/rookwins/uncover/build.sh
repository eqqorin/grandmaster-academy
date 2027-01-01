#!/usr/bin/env bash
set -euCo pipefail
export CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
W=$(realpath "${1:?scratch}")
T=$(dirname "$(realpath "$0")")
d="$W/uncover"
base=9221a615518de31e172f75398883d4a09e9d28d5
mkdir "$d"
git archive "$base" -- engine-core/{build.rs,kpk_gen.rs,kppk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests,examples} | tar xf - --strip-components=1 -C "$d"
# Match the trailing blank line in the originally compiled probe.
{ cat "$T/uncover.rs"; echo; } > "$d/src/search/uncover.rs"
(
    cd "$d"
python3 - <<'PY'
from pathlib import Path
f=Path('src/search.rs')
s=f.read_text()
for a,v in [
    ('mod emergency;', 'mod emergency;\nmod uncover;'),
    ('            let trim = selective', '''            let exposed = candidate.quiet
                && mv.kind == P
                && !advanced
                && !check
                && (depth >= 3 || selective)
                && uncover::reveals(b, mv);
            let trim = !exposed && selective'''),
    ('                    && !advanced\n                    && !self.frames','                    && !advanced\n                    && !exposed\n                    && !self.frames'),
]:
    assert s.count(a)==1
    s=s.replace(a,v)
f.write_text(s)
PY
    echo "ce186bd1cd796dc506a94a2b56a63eb53832b921a7d0b1522c2757eff4640116  src/search.rs" | sha256sum -c -
    echo "7c0d9864b0bc32c9d22553dff5c75493b309eadfb2272fb72859ede0e324808a  src/search/uncover.rs" | sha256sum -c -
    cargo build --locked --release --bin uci
    echo 'ae6610c6d3a36092e4cd604e931717b9e9175debf4e9f6616083ab997ca34b63  target/release/uci' | sha256sum -c -
    cargo test --locked --quiet
    cargo clippy --locked --all-targets -- -D warnings
)
p=$(realpath "$W/uncover")
cargo build --locked --release --lib --manifest-path "$p/Cargo.toml" --target wasm32-unknown-unknown
mkdir "$p/wasmcheck"
cp src/engine/sharedTable.js "$p/wasmcheck/"
echo '{"type":"module"}' > "$p/wasmcheck/package.json"
wasm-bindgen "$p/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$p/wasmcheck/wasm"
node engine-core/scripts/browser_parity.mjs "$p/target/release/uci" "$p/wasmcheck/wasm" 10000 | tee "$p/parity.txt"
cmp engine-core/experiments/escapes/parity.txt "$p/parity.txt"
sha256sum "$p/wasmcheck/wasm/gma_engine_bg.wasm"
echo "4faeb0a12b24b3fcaf737405d7fdd94bf81196c8cf1f59141d62a90c8af54ce7  $p/wasmcheck/wasm/gma_engine_bg.wasm" | sha256sum -c -
