set -euo pipefail
avoid=(--avoid "$L/followup.pgn" --avoid "$L/replication.pgn" --avoid "$A/validation.pgn" --avoid "$U/deeper.pgn" --avoid "$U/retest.pgn" --avoid "$D/deeper.pgn")
for f in experiments/*/development.pgn "$V"/sibling/*.pgn; do
  if [[ "$f" == "$V/sibling/"* && -f "${f%.pgn}.jsonl" ]];then continue;fi
  if [[ ! "$f" -ef "$HN/development.pgn" ]]; then avoid+=(--avoid "$f"); fi
done
python3 scripts/research_openings.py --teacher "$SF" --seed 2726261 --count 84 --avoid "$BZ/selective.pgn" "${avoid[@]}" --out "$HW/development.pgn"
