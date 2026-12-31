#!/usr/bin/env bash
# Rebuild in private directories and leave the checkout intact.
set -euo pipefail
E=engine-core/experiments/passers
D=$(mktemp -d)
echo "Working directory $D"
echo "f55b445dcc4441ecb848f7dd634bc2d2ed373937355b66275680d3458a67c179  $E/PLAN.md" | sha256sum --check
case "${1:-audit}" in
  audit)
    node "$E/verify.mjs" > "$D/keys.json"
    node "$E/select.mjs" > "$D/mailbox.txt"
    exit 0 ;;
  build) ;;
  *) exit 2 ;;
esac
export CARGO_NET_OFFLINE=true
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR
for tree in clean trial generator; do
  mkdir "$D/$tree"
  git archive 767feda6b217010c95919b1aa97f34bf66aedc73 -- \
    engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} |
    tar -x -C "$D/$tree" --strip-components=1
done
cp "$E/queen.rs" "$D/generator/src/"
cp "$E/sweep.rs" "$D/generator/src/bin/"
printf '\npub mod queen;\n' >> "$D/generator/src/lib.rs"
RUSTFLAGS='-C target-cpu=native' cargo build --manifest-path "$D/generator/Cargo.toml" --bin sweep --release --locked
for kind in 1 2 3; do
  "$D/generator/target/release/sweep" "$kind" "$D/$kind.bin" > "$D/$kind.json"
done
node "$E/verify.mjs" "$D" > "$D/keys.json"
node "$E/select.mjs" > "$D/trial/src/eval/mailbox.txt"
patch --batch --fuzz=0 -d "$D/trial" -p1 < "$E/passers.patch"
cp "$E/passers.rs" "$D/trial/src/eval/"
for tree in clean trial; do
  RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$D/$tree/Cargo.toml" --bin uci
  cp "$D/$tree/target/release/uci" "$D/$tree-uci"
done
sha256sum "$D/"*-uci
cat "$E/mailbox.rs" >> "$D/trial/src/eval/passers.rs"
cargo test --manifest-path "$D/trial/Cargo.toml" --release --locked
cargo build --target wasm32-unknown-unknown --lib --release --locked --manifest-path "$D/trial/Cargo.toml"
mkdir -p "$D/web/wasm"
cp src/engine/sharedTable.js "$D/web/"
echo '{"type":"module"}' > "$D/web/package.json"
wasm-bindgen "$D/trial/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$D/web/wasm"
node engine-core/scripts/browser_parity.mjs "$D/trial-uci" "$D/web/wasm" 10000
python3 "$E/../center/retest.py" "$D/clean-uci" "$D/trial-uci" --nodes 10000 > "$D/regular.json"
