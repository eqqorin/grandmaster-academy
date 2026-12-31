#!/usr/bin/env bash
# Apply only to an empty temporary copy of the source used in the trials.
set -euo pipefail
D=${1:?pass an empty temporary directory}
X=engine-core/experiments/coordination
test -d "$D" && test ! -e "$D/Cargo.toml" && test ! -e "$D/src" || exit 2
unset GMA_RESIDUAL_FILE GMA_NNUE_FILE RUSTFLAGS CARGO_TARGET_DIR
git archive 1964b9a -- engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} | tar -x --strip-components=1 -C "$D"
(cd "$D" && echo "adef5a4fe3667c49b2795c8c1a16b4fb6dfc6fe6304ce559980f388174cfc5a9  src/search.rs" | sha256sum --check)
cp "$X/mate_probe.rs" "$D/src/search/mate_probe.rs"
patch --batch --fuzz=0 -d "$D" -p1 < "$X/proof.patch"
case ${2:-proof} in
  proof) ;;
  shorter)
    sed -i 's/                && score.abs() < MATE_BOUND$/                \&\& score < MATE_SCORE - 3/' "$D/src/search.rs"
    grep -q '^                && score < MATE_SCORE - 3$' "$D/src/search.rs"
    cp "$X/shorter.rs" "$D/src/search/shorter.rs"
    printf '\n#[cfg(all(test, not(target_arch = "wasm32")))]\nmod shorter;\n' >> "$D/src/search.rs"
    ;;
  *) exit 2 ;;
esac
mkdir -p "$D/examples"
cp "$X/all_keys.rs" "$D/examples/"
RUSTFLAGS='-C target-cpu=native' cargo build --locked --manifest-path "$D/Cargo.toml" --release --bin uci
