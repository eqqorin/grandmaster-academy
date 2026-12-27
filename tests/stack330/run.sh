#!/usr/bin/env bash
# This job only uses a fresh local Supabase stack, never a linked project.
set -euo pipefail
umask 077
[[ "${GITHUB_ACTIONS:-}" == true && "$PLAYERS" =~ ^(100|500|1000)$ ]] || exit 2
src="$PWD"
mkdir -p "$src/stack-results"
tmp=$(mktemp -d "$RUNNER_TEMP/academy330.XXXXXX")
cd "$tmp"
unset SUPABASE_ACCESS_TOKEN SUPABASE_DB_PASSWORD SUPABASE_PROJECT_ID SUPABASE_URL
supabase --version
supabase init --help >/dev/null
supabase init --yes
supabase start --help >/dev/null
supabase status --help >/dev/null
supabase stop --help >/dev/null
cleanup(){
  supabase stop --no-backup >/dev/null 2>&1 || true
  rm -rf -- "$tmp"
}
trap cleanup EXIT
# Size the new synthetic stack for all fixture registrations before the timed run.
sed -i -E 's/^sign_in_sign_ups = [0-9]+/sign_in_sign_ups = 1200/' supabase/config.toml
grep -q '^sign_in_sign_ups = 1200' supabase/config.toml
supabase start -x studio,edge-runtime,logflare,vector,realtime,imgproxy,postgres-meta,storage-api,supavisor > start.txt
supabase status -o json > local.json
python3 "$src/tests/stack330/players.py" "$src"
export LOAD_TARGET=local_stack PROFILE=load BATCH_POLL=1 PLAYERS_FILE="$tmp/players.json"
export SUPABASE_PUBLISHABLE_KEY="$(jq -er '.PUBLISHABLE_KEY // .ANON_KEY' local.json)"
result=0
k6 run --quiet --address '' --no-usage-report --no-color --summary-export "$src/stack-results/summary.json" "$src/tests/load330/supabase-load-test.js" || result=$?
python3 "$src/tests/stack330/players.py" "$src" verify
exit "$result"
