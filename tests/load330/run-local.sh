#!/usr/bin/env bash
# A new loopback-only cluster every run. Use a non-root user with PostgreSQL binaries in PATH.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
mode=${1:-smoke}
case "$mode" in smoke|load) ;; *) echo 'Usage: bash run-local.sh [smoke|load]' >&2; exit 2;; esac
python=${PYTHON:-python3}
for tool in initdb pg_ctl psql k6 "$python"; do command -v "$tool" >/dev/null; done
"$python" -c 'import psycopg2'
[[ "$(id -u)" != 0 ]] || { echo 'Use a non-root account.' >&2; exit 2; }
work=$(mktemp -d)
out=$(mktemp -d "./run-$mode-XXXXXXXX")
echo "Results in $out"
pg_started=0
pid=""
cleanup() {
  if [[ -n "$pid" ]]; then kill -TERM "$pid" 2>/dev/null || true; wait "$pid" || true; fi
  if [[ "$pg_started" == 1 ]]; then pg_ctl -D "$work/data" -m fast -w stop >/dev/null || return 1; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
unset PGUSER PGPASSWORD PGSERVICE PGHOSTADDR PGSERVICEFILE PGOPTIONS PGDATABASE PGPASSFILE
export PGHOST=127.0.0.1 PGPORT=59761 PGUSER=fixture_owner PGDATABASE=postgres PGPASSFILE="$work/pgpass"
export PGSSLMODE=disable
"$python" - "$work" <<'PY'
import os, pathlib, secrets, sys
p=pathlib.Path(sys.argv[1])
password=secrets.token_urlsafe(32)
(p/'pgpass').write_text('127.0.0.1:59761:postgres:fixture_owner:'+password+'\n')
(p/'init').write_text(password+'\n')
PY
initdb -U "$PGUSER" -D "$work/data" --auth-local=peer --auth-host=scram-sha-256 --pwfile="$work/init" --encoding=UTF8 --locale=C --no-instructions > "$out/init.txt"
pg_ctl -D "$work/data" -l "$work/postgres.log" -o "-p $PGPORT -c unix_socket_directories='' -c listen_addresses=127.0.0.1 -c max_connections=32 -c shared_buffers=128MB -c log_min_duration_statement=100 -c jit=off" -w start
pg_started=1
psql -X -q -v ON_ERROR_STOP=1 -f fixture/schema.sql
psql -X -q -v ON_ERROR_STOP=1 -f ../../database/poll330.sql
psql -X -v ON_ERROR_STOP=1 -f fixture/plan.sql > "$out/plan.txt"
export FIXTURE_KEY="fixture-$("$python" -c 'import secrets; print(secrets.token_hex(16))')"
export LOAD_TARGET=fixture PROFILE="$mode"
"$python" fixture/adapter.py "$out/pool.json" > "$out/adapter.log" 2>&1 &
pid=$!
for step in {1..100}; do grep -q '^READY' "$out/adapter.log" && break; sleep 0.1; done
grep -q '^READY' "$out/adapter.log" || { cat "$out/adapter.log"; exit 1; }
status=0
env -i PATH="$PATH" HOME="$work" LOAD_TARGET=fixture PROFILE="$mode" PLAYERS="${PLAYERS:-500}" BATCH_POLL="${BATCH_POLL:-1}" FIXTURE_KEY="$FIXTURE_KEY" \
  k6 run --quiet --no-usage-report --address '' --no-color --summary-export "$out/summary.json" supabase-load-test.js \
  | tee "$out/k6.log" || status=$?
kill -TERM "$pid"
wait "$pid"
pid=""
psql -X -tA -v ON_ERROR_STOP=1 -c "SELECT json_build_object('rows',count(*),'players',count(DISTINCT owner),'keys',count(DISTINCT event_key),'matches',count(*) FILTER (WHERE kind='puzzle' AND body->>'title'=event_key AND body->>'solved'='true')) FROM gm.activity246" > "$out/rows.json"
psql -X -f fixture/readback-plan.sql > "$out/readback-plan.txt"
cat "$out/pool.json" "$out/rows.json"
if [[ "$status" != 0 ]]; then exit "$status"; fi
"$python" - "$out" <<'PY'
from pathlib import Path
import sys,json
out=Path(sys.argv[1])
def read(name): return json.loads((out/(name+'.json')).read_text())
pool, rows, metrics=read('pool'),read('rows'),read('summary')['metrics']
if not rows['keys']==rows['rows']==rows['matches']==metrics['successful_cycles']['passes']:
    sys.exit('Database count mismatch')
if rows['players']!=metrics['completed_players']['count'] or pool['pool_timeouts'] or pool['rollback_errors']:
    sys.exit('Player count or pool check failed')
print('Verified saved rows and local connection pool.')
PY
