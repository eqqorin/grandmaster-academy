#!/usr/bin/env bash
set -euCo pipefail
e=$(dirname "$(realpath "$0")")
w=$(realpath "${1:?scratch}")
p="$w/trial"
mkdir "$p"
git archive dfea215852fcecfc1aeaeb323531f5e1977a556b -- engine-core/{build.rs,kpk_gen.rs,kppk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests,examples} | tar xf - --strip-components=1 -C "$p"
(
  cd "$p"
  printf '%s\n' 'mod kpk_gen;' 'fn main() -> std::io::Result<()> { std::fs::write("kpk.bin", kpk_gen::solve()) }' > seed.rs
  rustc --edition=2021 -O seed.rs
  ./seed
)
g++ -Wall -Wextra -Werror -std=c++17 -O3 "$e/generate.cpp" -o "$w/generate"
"$w/generate" "$p/kpk.bin" "$w/optimistic.bin" "$w/strict.bin" "$p/draws.bin"
sha256sum "$p/kpk.bin" "$w/optimistic.bin" "$w/strict.bin" "$p/draws.bin"
