set -euo pipefail
for variant in speed compact probe;do
 (cd "$J/$variant"
  export CARGO_TARGET_DIR="$J/unit-$variant" CARGO_BUILD_JOBS=2
  cargo test --locked > "$J/$variant-unit.log" 2>&1
  case $variant in
    speed) grep static_cache_rejects "$J/$variant-unit.log";;
    compact) grep packed_moves_ "$J/$variant-unit.log";;
    probe) if grep -E 'static_cache_rejects|packed_moves_' "$J/$variant-unit.log";then exit 1;fi;;
  esac
  cargo clippy --locked --all-targets -- -D warnings > "$J/$variant-clippy.log" 2>&1
  echo "$variant"
  grep 'test result' "$J/$variant-unit.log"
  tail -1 "$J/$variant-clippy.log"
 )
done
