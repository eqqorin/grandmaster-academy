#!/usr/bin/env bash
set -euo pipefail
Y=$(realpath "${1:?workspace used for the combined trial}")
H=$(dirname "$(realpath "$0")")
src="$Y/both/combined/shelter"
dest="$Y/emergency"
mkdir "$dest"
cp -r "$src"/{Cargo.toml,Cargo.lock,src,build.rs,kpk_gen.rs,book,weights,net,tests} "$dest/"
cp "$H/emergency.rs" "$dest/src/search/emergency.rs"
cp "$H/budget.rs" "$dest/src/bin/budget.rs"
python3 - "$dest" "$H" <<'PY'
from pathlib import Path
import sys,json,hashlib
p=Path(sys.argv[1])/'src/search.rs'
h=Path(sys.argv[2])
assert hashlib.sha256(p.read_bytes()).hexdigest()==json.loads((h/'screen.json').read_text())['tests']['both']['search']
s=p.read_text()
a='let mut pv: Vec<String> = first_legal(&mut b)'
assert s.count(a)==1 and s.count('mod lifts;')==1
p.write_text(s.replace(a, a.replace('first_legal','emergency::select')).replace('mod lifts;', 'mod lifts;\npub mod emergency;'))
PY
export CARGO_NET_OFFLINE=true
unset GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR
export RUSTFLAGS='-C target-cpu=native'
cargo clippy --locked --all-targets --manifest-path "$dest/Cargo.toml" -- -D warnings
cargo test --locked --manifest-path "$dest/Cargo.toml"
cargo build --locked --release --manifest-path "$dest/Cargo.toml" --bin budget --bin uci
sha256sum "$dest/src/search.rs" "$dest/target/release/"{budget,uci}
unset RUSTFLAGS
p="$dest"
cargo build --locked --release --lib --manifest-path "$p/Cargo.toml" --target wasm32-unknown-unknown
mkdir "$p/web"
cp src/engine/sharedTable.js "$p/web/"
echo '{"type":"module"}' > "$p/web/package.json"
wasm-bindgen "$p/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$p/web/wasm"
node engine-core/scripts/browser_parity.mjs "$p/target/release/uci" "$p/web/wasm" 10000 | tee "$p/parity.txt"
cmp "$p/parity.txt" "$H/parity.txt"
sha256sum "$p/web/wasm/gma_engine_bg.wasm"
