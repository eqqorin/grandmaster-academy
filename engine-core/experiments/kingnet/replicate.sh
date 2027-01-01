set -euo pipefail
avoid=(--avoid "$L/followup.pgn" --avoid "$A/validation.pgn" --avoid "$U/deeper.pgn" --avoid "$U/retest.pgn" --avoid "$D/deeper.pgn")
for f in experiments/*/development.pgn; do
  if [[ ! "$f" -ef "$L/replication.pgn" ]]; then avoid+=(--avoid "$f"); fi
done
python3 scripts/research_openings.py --teacher "$SF" --seed 827246 --count 192 "${avoid[@]}" --out "$T/replication.pgn"
