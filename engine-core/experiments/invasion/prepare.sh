#!/usr/bin/env bash
set -euCo pipefail
a=$(realpath "$1")
cd "$(git rev-parse --show-toplevel)"
source_rev=4c55d7b3bc7375b594d9f7d9d00f334eeb09dc0b
upstream=bb6342ef9bcccfa7bedab4dfa818e6550a16d7b2
t=$(git merge-tree --write-tree "$source_rev" "$upstream")
test "$t" = f25ad8d39b6f6a1341d7fedf5881b9d162c7f423
mkdir "$a"
git archive "$t" -- engine-core/{build.rs,kpk_gen.rs,kppk_gen.rs,major_gen.rs,major_index.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests,examples} |tar xf - --strip-components=1 -C "$a"
