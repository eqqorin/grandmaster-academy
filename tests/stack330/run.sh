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
# The CLI ships with a single Kong worker. Size the disposable gateway for persistent
# downstream sockets AND its upstream PostgREST connections. No hosted settings change.
kong=$(docker ps --filter 'name=^/supabase_kong_' --format '{{.Names}}')
[[ "$kong" == supabase_kong_* && "$kong" != *$'\n'* ]] || exit 3
gateway_config(){
  docker exec "$kong" sh -c 'grep -E "^[[:space:]]*(worker_processes|worker_connections|worker_rlimit_nofile)[[:space:]]" /usr/local/kong/nginx.conf'
}
echo "CLI gateway defaults"
gateway_config
echo "Available CPU cores: $(nproc)"
docker exec -e KONG_NGINX_MAIN_WORKER_PROCESSES=4 -e KONG_NGINX_WORKER_PROCESSES=4 -e KONG_NGINX_EVENTS_WORKER_CONNECTIONS=8192 \
  -e KONG_NGINX_MAIN_WORKER_RLIMIT_NOFILE=8192 "$kong" kong reload > reload.txt
echo "Load test gateway"
applied_config=$(gateway_config)
printf '%s\n' "$applied_config"
grep -Eq '^[[:space:]]*worker_processes[[:space:]]+4;' <<< "$applied_config" || {
  echo 'The disposable gateway did not apply the requested worker count.'
  exit 4
}
for attempt in {1..20}; do
  if curl -fsS --max-time 2 http://127.0.0.1:54321/auth/v1/health >/dev/null; then break; fi
  sleep 1
done
python3 "$src/tests/stack330/players.py" "$src"
export LOAD_TARGET=local_stack PROFILE=load BATCH_POLL=1 PLAYERS_FILE="$tmp/players.json"
export SUPABASE_PUBLISHABLE_KEY="$(jq -er '.PUBLISHABLE_KEY // .ANON_KEY' local.json)"
docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}'
# Capture utilization during the plateau, not just idle before/after values.
# Log aggregate process counters only. Keep request rate and gates unchanged.
(
  sleep 100
  for sample in 1 2 3; do
    echo "Hold utilization $sample"
    docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}'
    ps -C k6 -o comm,%cpu,rss || true
    sleep 8
  done
) &
sampler=$!
result=0
k6 run --quiet --address '' --no-usage-report --no-color --summary-export "$src/stack-results/summary.json" "$src/tests/load330/supabase-load-test.js" || result=$?
kill "$sampler" 2>/dev/null || true
wait "$sampler" 2>/dev/null || true
docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}'
# Aggregate only. Do not publish raw request headers, session material or gateway logs.
docker logs "$kong" 2>&1 | awk '
 /worker_connections are not enough/{capacity++}
 /too many open files|Too many open files/{files++}
 /upstream timed out/{timeouts++}
 END {print "Gateway warnings: capacity", capacity+0, "file limit", files+0, "upstream timeout", timeouts+0}'
python3 "$src/tests/stack330/players.py" "$src" verify
exit "$result"
