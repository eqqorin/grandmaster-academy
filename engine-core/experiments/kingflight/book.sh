set -euo pipefail
mkdir -p "$NW/sibling"
git ls-tree -r --full-tree --name-only "$SIB2" |
  grep -E '^engine-core/experiments/[^/]+/development.pgn$' |
  while read -r path; do
    git show "$SIB2:$path" > "$NW/sibling/$(basename "$(dirname "$path")").pgn"
  done
avoid=(--avoid "$L/followup.pgn" --avoid "$L/replication.pgn" --avoid "$A/validation.pgn" --avoid "$U/deeper.pgn" --avoid "$U/retest.pgn" --avoid "$D/deeper.pgn" --avoid "$BZ/selective.pgn")
for f in experiments/*/development.pgn "$NW"/sibling/*.pgn;do
 if [[ ! "$f" -ef "$ND/development.pgn" ]];then avoid+=(--avoid "$f");fi
done
python3 scripts/research_openings.py --teacher "$SF" --seed 5410273 --count 160 "${avoid[@]}" --out "$NW/development.pgn"
