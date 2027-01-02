#!/usr/bin/env bash
set -euCo pipefail
export PYTHONDONTWRITEBYTECODE=1 CARGO_BUILD_JOBS=2 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_NET_OFFLINE=true CARGO_INCREMENTAL=0
unset GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR RUSTFLAGS
E=$(dirname "$(realpath "$0")")
P=$(realpath "${1:?firstpass crate}")
D=$(realpath "${2:?empty directory}")
python3 "$E/build.py" "$P" "$D" red
if cargo test --locked --manifest-path "$D/trial/Cargo.toml" --lib frontier_checks > "$D/red.log" 2>&1
then
  exit 1
fi
grep 'wrong pawn source mask' "$D/red.log" | head -1
grep 'wrong move witness' "$D/red.log"
for arm in both pawns witness; do
  python3 "$E/build.py" "$P" "$D" "$arm"
done
build_trial() {
  local branch="$1"
  local args=(--manifest-path "$branch/trial/Cargo.toml" --locked)
  {
    cargo clippy "${args[@]}" --all-targets -- -D warnings
    cargo test "${args[@]}" -- --test-threads=2 --show-output
    RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci
  } > "$branch/build.log" 2>&1
  grep 'ordered tactical lists checked' "$branch/build.log"
  grep -c ' \.\.\. ok$' "$branch/build.log"
}
build_trial "$D" &
both=$!
build_trial "$D/pawns" &
pawns=$!
build_trial "$D/witness" &
witness=$!
wait "$both"
wait "$pawns"
wait "$witness"
