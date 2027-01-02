#!/usr/bin/env bash
# Run from the repository root on Linux. All new games and weights stay local.
set -euo pipefail
: "${REFERENCE:?absolute path to native sf_19}" "${CONTROL:?absolute path to baseline UCI}"
: "${CORE:?logical CPU for the timed games}"
D=$(mktemp -d)
printf 'Offline trial directory %s\n' "$D"
S=engine-core/scripts
T=engine-core/trainer
X=engine-core/experiments/expansion
M=engine-core/Cargo.toml
book="$X/development.pgn"
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE RUSTFLAGS
export OPENBLAS_NUM_THREADS=1
export CARGO_TARGET_DIR="$D/target"
cargo build --locked --release --manifest-path "$M" --bin eval_probe
cp "$CARGO_TARGET_DIR/release/eval_probe" "$D/base"
cp "$CONTROL" "$D/quick"

function build_crownforge_view {
  RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --manifest-path "$M" \
    --features "$2" --bin uci --bin eval_probe
  cp "$CARGO_TARGET_DIR/release/uci" "$D/$1"
  cp "$CARGO_TARGET_DIR/release/eval_probe" "$D/$1-probe"
}

function label_crownforge_games {
  local archive=$1
  shift
  python3 "$T/label_games.py" --teacher "$REFERENCE" --seed 62471 --nodes 3200 --jobs 4 \
    --out "$D/$archive.jsonl" "$@"
}

build_crownforge_view correct correction-history
build_crownforge_view carry uci-hints
python3 "$S/check_uci_hints.py" "$D/carry" "$X/expanded-quick.pgn" > "$D/reset.json"
label_crownforge_games original
label_crownforge_games expanded --extend "$D/original.jsonl" --branches 4
label_crownforge_games followup --extend "$D/expanded.jsonl" --branches 7 --followup
python3 "$T/train_residual.py" --input "$D/expanded.jsonl" --probe "$D/base" --out "$D/expanded.bin"
GMA_RESIDUAL_FILE="$D/expanded.bin" build_crownforge_view expanded residual-eval

for model in mono dual
do
  flags=()
  if [[ $model == dual ]]; then flags+=(--dual); fi
  python3 "$T/train_residual.py" --input "$D/followup.jsonl" --probe "$D/base" \
    --threads 1 --epochs 24 --lr .0005 --seed 773 --train-half "${flags[@]}" \
    --out "$D/$model.bin" --parity "$D/$model-parity.jsonl" | tee "$D/$model.log"
  GMA_RESIDUAL_FILE="$D/$model.bin" build_crownforge_view "$model" residual-eval
  python3 "$T/check_correction.py" "$D/$model-probe" "$D/$model-parity.jsonl"
done
for earlier in mono expanded
do
  python3 "$T/compare_corrections.py" --input "$D/followup.jsonl" \
    --before "$D/$earlier-probe" --after "$D/dual-probe" > "$D/$earlier-vs-dual.json"
done
python3 "$T/compare_corrections.py" --input "$D/followup.jsonl" --all-test \
  --before "$D/mono-probe" --after "$D/dual-probe" > "$D/all-test.json"
for model in correct mono dual
do
  python3 "$S/tactics.py" "$D/quick" "$D/$model" --count 1279 --nodes 10000 --profile
done
python3 "$S/compare_openings.py" "$D/quick" "$D/mono" "$D/dual" --teacher "$REFERENCE" \
  --book "$book" --offset 40 --count 32 --nodes 120000 --review-nodes 200000 > "$D/handoffs.json"

function play_crownforge_pairs {
  local name=$1-$2 other=$D/$2 offset=$3 pairs=$4
  shift 4
  local options=() prefix=()
  if [[ $other == "$D/external" ]]; then
    other="$REFERENCE"
    options=(--full-reference)
  fi
  if [[ $1 == --ms ]]; then prefix=(taskset -c "$CORE"); fi
  "${prefix[@]}" python3 "$S/gauntlet.py" "$D/${name%-*}" "$other" \
    --book "$book" --offset "$offset" --pairs "$pairs" --out "$D/$name.jsonl" "${options[@]}" "$@"
  python3 "$S/archive_match.py" "$D/$name.jsonl" "$D/$name.pgn" --book "$book"
  python3 "$S/match_report.py" "$D/$name.jsonl" --book "$book" > "$D/$name.json"
}

for model in correct carry mono dual
do
  play_crownforge_pairs "$model" quick 40 16 --nodes 8000 --jobs 2
done
play_crownforge_pairs correct external 72 6 --ms 150 --jobs 1
play_crownforge_pairs dual external 78 6 --ms 150 --jobs 1
play_crownforge_pairs dual mono 56 16 --ms 45 --jobs 1
play_crownforge_pairs mono external 84 6 --ms 150 --jobs 1
# Re-evaluate the archived games. Replaying by clock yields different positions.
for study in correct dual mono
do
  python3 "$S/defensive_decisions.py" --teacher "$REFERENCE" \
    "engine-core/experiments/perspectives/$study-external.pgn" > "$D/$study-mistakes.json"
  for model in quick mono dual
  do
    python3 "$S/retry_defenses.py" --teacher "$REFERENCE" --candidate "$D/$model" \
      --cases "$D/$study-mistakes.json" > "$D/$model-retry-$study.json"
  done
  python3 "$S/review_retries.py" --teacher "$REFERENCE" --nodes 400000 \
    --cases "$D/$study-mistakes.json" "$D/"{quick,mono,dual}"-retry-$study.json" > "$D/review-$study.json"
done
python3 "$S/review_tactics.py" --teacher "$REFERENCE" "$D/quick" "$D/mono" "$D/dual" > "$D/swings.json"
python3 engine-core/experiments/perspectives/round82.py --teacher "$REFERENCE" \
  "$D/quick" "$D/mono" "$D/dual" > "$D/round82.json"
GMA_RESIDUAL_FILE="$D/dual.bin" build_crownforge_view pawnroot classical-pawn-roots
python3 "$S/tactics.py" "$D/dual" "$D/pawnroot" --count 1279 --nodes 10000 --profile
