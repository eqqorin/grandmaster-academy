set -euo pipefail
avoid=(--avoid "$L/followup.pgn" --avoid "$L/replication.pgn" --avoid "$A/validation.pgn" --avoid "$U/deeper.pgn" --avoid "$U/retest.pgn" --avoid "$D/deeper.pgn")
for f in experiments/*/development.pgn "$V"/sibling/*.pgn; do
  if [[ "$f" == "$V/sibling/"* && -f "${f%.pgn}.jsonl" ]];then continue;fi
  if [[ ! "$f" -ef "$BZ/development.pgn" ]]; then avoid+=(--avoid "$f"); fi
done
if [[ "${1:-}" == selective ]];then
  python3 scripts/research_openings.py --teacher "$SF" --seed 1920318 --count 4 --avoid "$BZ/development.pgn" "${avoid[@]}" --out "$V/selective.pgn"
else
  python3 scripts/research_openings.py --teacher "$SF" --seed 1920317 --count 160 "${avoid[@]}" --out "$V/development.pgn"
fi
