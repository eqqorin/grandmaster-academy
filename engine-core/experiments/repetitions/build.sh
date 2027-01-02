#!/usr/bin/env bash
set -euo pipefail
E=engine-core/experiments/repetitions
D=$(realpath "${1:?empty scratch directory}")
export CARGO_NET_OFFLINE=true
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR RUSTFLAGS
test -d "$D" && test ! -e "$D/control" && test ! -e "$D/trial"
rustc --version
node --version
sha256sum "$E"/{PLAN.md,search.patch,expectations.patch,repeats.rs,replay.mjs,compare.mjs}
node "$E/replay.mjs" | cmp - "$E/summary.json"
node "$E/replay.mjs" --cases > "$D/cases.json"
for name in control trial; do
    mkdir "$D/$name"
    git archive 20646951ddd6c52a4b25a7c3a595b8c846b40654 -- engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} | tar -x -C "$D/$name" --strip-components=1
    echo "4c2df4a12b370f5d7883d276dc71163c63a3b010e4becb9bfd1b06fb1ac226cf  $D/$name/src/search.rs" | sha256sum --check
    if [ "$name" = trial ]; then
        patch --fuzz=0 --batch -p1 -d "$D/trial" < "$E/search.patch"
        cp "$E/repeats.rs" "$D/trial/src/search/"
        patch --fuzz=0 --batch -p1 -d "$D/trial" < "$E/expectations.patch"
        cargo test --locked --manifest-path "$D/trial/Cargo.toml"
        cargo build --release --locked --manifest-path "$D/trial/Cargo.toml" --target wasm32-unknown-unknown --lib
    else
        cargo test --locked --manifest-path "$D/control/Cargo.toml"
    fi
    cargo build --release --locked --manifest-path "$D/$name/Cargo.toml" --bin uci
    sha256sum "$D/$name/target/release/uci"
done
node "$E/compare.mjs" "$D/cases.json" "$D/control/target/release/uci" "$D/trial/target/release/uci"
