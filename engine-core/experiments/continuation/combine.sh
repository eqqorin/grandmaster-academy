#!/usr/bin/env bash
# Build the two existing changes together, in an empty directory only.
set -euo pipefail
E=engine-core/experiments/continuation
P=engine-core/experiments/passers
D=${1:?new private scratch directory}
CONTROL=${2:?default native UCI}
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR
export CARGO_NET_OFFLINE=true
mkdir "$D/trial"
git archive b843921af402cffd7a3b581538f669e7ad6ab7a0 -- \
    engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} |
    tar -x -C "$D/trial" --strip-components=1
patch --batch --fuzz=0 -p1 -d "$D/trial" < "$E/search.patch"
cp "$E/continuation.rs" "$D/trial/src/search/"
patch --batch --fuzz=0 -p1 -d "$D/trial" < "$P/passers.patch"
cp "$P/passers.rs" "$D/trial/src/eval/"
node "$P/select.mjs" > "$D/trial/src/eval/mailbox.txt"
cat "$P/mailbox.rs" >> "$D/trial/src/eval/passers.rs"
M="$D/trial/Cargo.toml"
RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$M" --bin uci
cp "$D/trial/target/release/uci" "$D/both-uci"
sha256sum "$CONTROL" "$D/both-uci" "$E/COMBINE.md"
cargo test --locked --release --manifest-path "$M"
cargo build --target wasm32-unknown-unknown --lib --release --locked --manifest-path "$M"
mkdir -p "$D/web/wasm"
cp src/engine/sharedTable.js "$D/web/"
echo '{"type":"module"}' > "$D/web/package.json"
wasm-bindgen "$D/trial/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$D/web/wasm"
node engine-core/scripts/browser_parity.mjs "$D/both-uci" "$D/web/wasm" 10000
for n in 10000 20000; do
    python3 "$E/../center/retest.py" "$CONTROL" "$D/both-uci" --nodes "$n" > "$D/both-$n.json"
done
