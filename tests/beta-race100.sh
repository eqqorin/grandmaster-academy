#!/usr/bin/env bash
# Use only the disposable PostgreSQL instance created by the CI job.
set -euo pipefail
cd "$(dirname "$0")"
psql -X -v ON_ERROR_STOP=1 -f beta100.sql
psql -X -v ON_ERROR_STOP=1 -v race=1 -f beta100.sql
approve() {
  psql -X -v ON_ERROR_STOP=1 -v player="$1" <<'SQL'
begin;
select id as target from academy_beta.applications where applicant=md5('player'||:'player')::uuid \gset
set local role authenticated;
select public.test_identity(0);
select public.academy_beta100('accept',jsonb_build_object('id',:'target'));
select pg_sleep(0.4);
commit;
SQL
}
approve 2 & first=$!
approve 3 & second=$!
success=0
if wait "$first"; then success=$((success+1)); fi
if wait "$second"; then success=$((success+1)); fi
test "$success" -eq 1
test "$(psql -XAtc "select count(*) from academy_beta.applications where status='accepted'")" = 1
test "$(psql -XAtc "select public.academy_beta_status100()->>'state'")" = full
echo 'One final approval succeeded. No extra seat issued.'
