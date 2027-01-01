set -euo pipefail
avoid=(--avoid "$A/validation.pgn" --avoid "$U/deeper.pgn" --avoid "$U/retest.pgn" --avoid "$D/deeper.pgn")
for f in experiments/*/development.pgn; do
  if [[ ! "$f" -ef "$L/development.pgn" ]]; then avoid+=(--avoid "$f"); fi
done
python3 scripts/research_openings.py --teacher "$SF" --seed 15239419 --count 128 "${avoid[@]}" --out "$T/development.pgn"
