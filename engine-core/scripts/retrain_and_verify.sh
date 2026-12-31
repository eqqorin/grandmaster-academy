#!/usr/bin/env bash
# Run from a trusted checkout with ordinary libpq authentication, never a browser.
set -Eeuo pipefail
umask 077
root=$(cd "$(dirname "$0")/../.." && pwd)
cd "$root"
core="$root/engine-core"
weights="$core/weights"
anchor=${GMA_ANCHOR:-"$core/data/anchor.epd"}
prod="$weights/gma-net-prod.nnue"
[[ -f $prod ]] || prod="$core/net/gma-net-v1.nnue"
[[ -s $prod && -s $anchor ]] || { echo 'Missing trusted production network or anchor EPD' >&2; exit 2; }
for tool in cargo node npm python3 psql fastchess flock sha256sum; do command -v "$tool" >/dev/null; done
exec 9>"$weights/.lock"
flock -n 9 || { echo 'A release is already running' >&2; exit 2; }
commit=$(git rev-parse HEAD)
git diff --quiet HEAD -- || { echo 'Commit source changes before an SPRT run.' >&2; exit 2; }
work=$(mktemp -d "$core/.training-XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
unset GMA_NNUE_FILE
before=$(sha256sum "$prod" | cut -d' ' -f1)
cp "$prod" "$work/baseline.nnue"
version=$(cat "$weights/engine-id")
[[ $version =~ ^gma-engine-v([0-9]{1,2})\.[0-9]+-(nnue|smp-tb)$ ]] || exit 2
next="gma-engine-v$((10#${BASH_REMATCH[1]}+1)).0-nnue"
cursor=0
if [[ -f $weights/release.json ]]; then
  cursor=$(python3 - "$weights/release.json" "$version" "$before" <<'PY'
import sys, json
data = json.load(open(sys.argv[1]))
if data['version'] != sys.argv[2] or data['sha256'] != sys.argv[3]:
    raise ValueError("Baseline does not match release receipt")
print(int(data["cursor"]))
PY
)
fi
[[ $cursor =~ ^[0-9]+$ ]] || exit 2
# No SQL supplied by the browser, no service-role key. This login has SELECT only.
PGSSLMODE=${PGSSLMODE:-verify-full} PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=60000' \
  psql -X -w -q -v ON_ERROR_STOP=1 -v cursor="$cursor" >"$work/queue.csv" <<'SQL'
copy (select id,fen,gma_eval_cp,reference_eval_cp,game_result
      from academy.active_learning_queue where id > :'cursor'::bigint
      order by id limit 60000) to stdout with (format csv);
SQL
unset PGPASSWORD PGUSER PGDATABASE PGSERVICE PGPASSFILE PGHOST PGPORT
if [[ ! -s $work/queue.csv ]]; then echo 'No new positions. No release.'; exit 75; fi
python3 "$core/scripts/mix.py" "$work" "$anchor" "$cursor"
candidate="$work/gma-net-candidate.nnue"
python3 "$core/trainer/train_nnue.py" "$work/mixed.epd" --pov white --resume-net "$work/baseline.nnue" \
  --out "$candidate" --epochs "${GMA_EPOCHS:-12}" --seed 909
if cmp -s "$work/baseline.nnue" "$candidate"; then echo 'Identical network. No release.'; exit 75; fi
build_uci() {
  local file=$1 name=$2
  GMA_NNUE_FILE="$file" cargo build --manifest-path "$core/Cargo.toml" --locked --release \
    --bin uci --target-dir "$work/target-$name"
  cp "$work/target-$name/release/uci" "$work/gma-engine-$name"
  "$work/gma-engine-$name" --verify-net "$file"
}
build_uci "$work/baseline.nnue" prod
build_uci "$candidate" candidate
GMA_NNUE_FILE="$candidate" cargo test --manifest-path "$core/Cargo.toml" --locked --release
python3 "$core/scripts/openings.py"
(
  cd "$work"
  fastchess -engine cmd="$work/gma-engine-candidate" name=gma-engine-candidate \
    -engine cmd="$work/gma-engine-prod" name=gma-engine-prod \
    -each proto=uci tc=5+0.05 -games 2 -rounds 100000 -repeat \
    -concurrency "${GMA_CONCURRENCY:-2}" -srand 909 \
    -openings file="$core/book/balanced8.pgn" format=pgn order=random plies=16 \
    -sprt elo0=0 elo1=10 alpha=0.05 beta=0.05 model=logistic \
    -report penta=true -events file=match.ndjson -ratinginterval 100
)
python3 "$core/scripts/sprt.py" "$work/match.ndjson"
[[ $before == "$(sha256sum "$prod" | cut -d' ' -f1)" && "$version" == "$(cat "$weights/engine-id")" ]] || exit 2
# Stage only after H1. Test a clean, isolated copy before updating this checkout.
mkdir "$work/stage"
git archive "$commit" | tar -xf - -C "$work/stage"
stage="$work/stage"
cp "$candidate" "$stage/engine-core/weights/gma-net-prod.nnue"
printf '%s\n' "$next" > "$stage/engine-core/weights/engine-id"
python3 - "$work" "$before" "$next" <<'PY'
import hashlib, json, re, sys
from pathlib import Path
work = Path(sys.argv[1])
# Invalidate the installed PWA cache together with the model.
sw, vitals = (work/'stage'/name for name in ('sw.js', 'vitals282.mjs'))
cache = re.search(r'const cacheName = prefix \+ "(\d+)";', sw.read_text())
if not cache or f'const build={cache[1]};' not in vitals.read_text():
    raise ValueError('PWA cache and client build differ')
new = int(cache[1])+1
sw.write_text(sw.read_text().replace(cache[0],f'const cacheName = prefix + "{new}";',1))
vitals.write_text(vitals.read_text().replace(f'const build={cache[1]};', f'const build={new};',1))
receipt = json.loads((work/'mix.json').read_text())
receipt.update(version=sys.argv[3],baseline=sys.argv[2],decision='sprt_h1',
               sha256=hashlib.sha256((work/'gma-net-candidate.nnue').read_bytes()).hexdigest())
(work/'stage/engine-core/weights/release.json').write_text(json.dumps(receipt,indent=2)+'\n')
PY
(cd "$stage" && npm ci --no-audit --no-fund && npm run verify-release)
[[ "$(git rev-parse HEAD)" == "$commit" ]] && git diff --quiet HEAD -- || exit 2
# All replacement files are on the same filesystem. A release is distributed
# as one Git change, never served from a live training directory.
for file in engine-core/weights/{gma-net-prod.nnue,release.json,engine-id} src/engine/release.js sw.js vitals282.mjs; do
  mv -f "$stage/$file" "$root/$file"
done
cp -R "$stage/src/engine/wasm/." "$root/src/engine/wasm/"
echo "Verified $next. Review and commit the version, receipt, weights and generated browser files together."
