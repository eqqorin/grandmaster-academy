#!/usr/bin/env bash
# Diagnostic only. The games use the already frozen Rescue executable.
set -euo pipefail
src=$(realpath "${1:?defensive parent crate}")
d=$(realpath "${2:?scratch directory}")/contact
P=$(dirname "$(realpath "$0")")
mkdir "$d"
cp -r "$src"/{src,Cargo.toml,Cargo.lock,book,net,weights,tests,build.rs,kpk_gen.rs} "$d/"
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
args=(--locked --manifest-path "$d/Cargo.toml")
python3 - "$d/src" "$P/contact.rs" <<'PY'
from pathlib import Path
import sys
src,patch=map(Path,sys.argv[1:])
p=src/'eval.rs'
text=p.read_text()
for orig,updated in [
    ('include!("params.rs");','mod contact;\ninclude!("params.rs");'),
    ('(base + threats.score(b)).clamp(-28000, 28000)',
     '(base + threats.score(b) + contact::score(b, entry.info, phase)).clamp(-28000, 28000)')
]:
    assert text.count(orig)==1
    text=text.replace(orig,updated)
p.write_text(text)
tests=patch.read_text().split('#[cfg(test)]',1)[1]
with (src/'eval/contact.rs').open('x') as file:
    file.write('use super::*;\npub(super) fn score(_: &Board, _: Pawns, _: i32) -> i32 { 0 }\n#[cfg(test)]'+tests)
PY
if cargo test "${args[@]}" --lib eval::contact >"$d/red.log" 2>&1; then exit 1; fi
grep -F '0 passed; 2 failed' "$d/red.log"
cp "$P/contact.rs" "$d/src/eval/contact.rs"
cargo clippy "${args[@]}" --all-targets -- -D warnings
cargo test "${args[@]}" -- --test-threads=2
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci
sha256sum "$d/target/release/uci" "$d/src/eval.rs" "$d/src/eval/contact.rs"
