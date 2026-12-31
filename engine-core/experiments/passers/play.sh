#!/usr/bin/env bash
# Run from the repository root on a fresh validated build. No overwriting logs.
set -euo pipefail
D=${1:?Supply the build directory}
E=engine-core/experiments/passers
S=engine-core/scripts
book=engine-core/experiments/threats/development.pgn
: "${REFERENCE:?Supply the original full reference path}"
echo "f55b445dcc4441ecb848f7dd634bc2d2ed373937355b66275680d3458a67c179  $E/PLAN.md
406d0161a377084c81138f897be02b7ecbccd325afa7a556c183c742b7595a9f  $book
2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd  $REFERENCE" | sha256sum --check
case ${2:?Choose external or default} in
  external) tag=passers-external; cores=6; opponent=$REFERENCE
    flags=(--full-reference --pairs 8 --offset 68 --ms 150 --jobs 1) ;;
  default) tag=passers-default; cores=0,1; opponent="$D/clean-uci"
    flags=(--pairs 20 --offset 76 --nodes 12000 --jobs 2) ;;
  *) exit 2 ;;
esac
test ! -e "$D/$tag.jsonl"
test ! -e "$D/$tag.pgn"
taskset -c "$cores" python3 "$S/gauntlet.py" "$D/trial-uci" "$opponent" --book "$book" \
  "${flags[@]}" --out "$D/$tag.jsonl"
python3 "$S/archive_match.py" "$D/$tag.jsonl" "$D/$tag.pgn" --book "$book"
