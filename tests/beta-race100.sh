#!/usr/bin/env bash
# Use only the disposable PostgreSQL instance created by the CI job.
set -euo pipefail
cd "$(dirname "$0")"
# Profile and chat fixtures roll back before the concurrent signup test.
psql -X -v ON_ERROR_STOP=1 -f welcome111.sql
psql -X -v ON_ERROR_STOP=1 -f chat112.sql
psql -X -v ON_ERROR_STOP=1 -f lobby113.sql
psql -X -v ON_ERROR_STOP=1 -f social113.sql
psql -X -v ON_ERROR_STOP=1 -f duel113.sql
for suite in weekly115 referral115 analytics115 fair126 beta115 rewards115 perks117 club117 push118 events118 custom119; do
  psql -X -v ON_ERROR_STOP=1 -f "$suite.sql"
done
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

# Complete the winner's fixture, then race two separate admin connections.
psql -X -v ON_ERROR_STOP=1 <<'SQL'
update academy_beta.rewards r set stage='review',reviewed_game=gen_random_uuid(),
  puzzles=array['a','b','c','d','e'],feedback='A helpful review.',title='Royal Scout',
  submitted_at=now(),destination=u.email
  from academy_beta.applications a join auth.users u on u.id=a.applicant
  where r.application_id=a.id and a.status='accepted';
select id as target from academy_beta.applications where status='accepted' \gset
begin;
set local role authenticated;
select public.test_identity(0);
select public.academy_beta100('approve_reward',jsonb_build_object('id',:'target'))->>'state';
commit;
SQL
transition() {
  psql -X -v ON_ERROR_STOP=1 -v operation="$1" -v ref="$2" <<'SQL'
begin;
select id as target from academy_beta.applications where status='accepted' \gset
set local role authenticated;
select public.test_identity(0);
select public.academy_beta100(:'operation',jsonb_build_object('id',:'target',
  'reference',:'ref','confirm',true))->>'state';
select pg_sleep(0.4);
commit;
SQL
}
for operation in begin_payout record_paid; do
  transition "$operation" LOCALRACE001 & first=$!
  transition "$operation" LOCALRACE002 & second=$!
  success=0
  if wait "$first"; then success=$((success+1)); fi
  if wait "$second"; then success=$((success+1)); fi
  test "$success" -eq 1
done
test "$(psql -XAtc "select count(*) from academy_beta.payments where amount_cents=500")" = 1
test "$(psql -XAtc "select count(*) from academy_beta.rewards where stage='paid'")" = 1
echo 'Concurrent payout starts and receipt submissions recorded one reward.'

bash load-db130.sh
