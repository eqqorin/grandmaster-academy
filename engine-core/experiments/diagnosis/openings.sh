set -euo pipefail
avoid=(--avoid "$A/validation.pgn" --avoid "$U/deeper.pgn" --avoid "$U/retest.pgn" --avoid "$D/deeper.pgn")
for f in experiments/*/development.pgn; do
  if [[ ! "$f" -ef "$I/development.pgn" ]]; then avoid+=(--avoid "$f"); fi
done
python3 scripts/research_openings.py --teacher "$SF" --seed 118599 --count 100 "${avoid[@]}" --out "$J/development.pgn"
