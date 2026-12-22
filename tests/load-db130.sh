#!/usr/bin/env bash
# Disposable CI cluster only. Run from tests/ after beta-race100.sh has made
# the authenticated and anon roles. Never connect to the application database.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && ${PGHOST:-} == 127.0.0.1 && ${PGUSER:-} == postgres &&
   ${PGDATABASE:-} == postgres && -z ${PGSERVICE:-} && -z ${PGHOSTADDR:-} ]] || {
  echo "Only the disposable Actions postgres service is supported." >&2
  exit 1
}
cd "$(dirname "$0")"
db="academy_load130_$$_${RANDOM}"
# The cleanup trap is installed only once we own a new database.
createdb -h 127.0.0.1 -U postgres --maintenance-db=postgres "$db"
trap 'dropdb -h 127.0.0.1 -U postgres --maintenance-db=postgres "$db"' EXIT
sql() { psql -XqAt -h 127.0.0.1 -U postgres -d "$db" -v ON_ERROR_STOP=1 "$@"; }
{
  # Reuse the local auth and lobby setup, including the real 0006–0008
  # migrations. Roles are cluster-wide and already exist in this service.
  awk '/^create role / {next} {print} /202612210008_lobby113[.]sql$/ {found=1;exit} END {if(!found)exit 1}' lobby113.sql
  cat <<'SQL'
create table academy.player_regions(user_id uuid primary key,code text);
create table academy.profile_cards(player text primary key,photo text,held boolean default false,revision integer default 1);
\ir ../supabase/migrations/202612210009_chat113.sql

insert into auth.users(id,email_confirmed_at)
  select md5('test112/'||i)::uuid,now() from generate_series(10,1609) i;
insert into auth.sessions
  select md5('session112/'||i)::uuid,md5('test112/'||i)::uuid from generate_series(10,1609) i;
insert into academy.players(id,handle)
  select public.player112(i),'Load'||i from generate_series(10,1609) i;
insert into academy.lobby_lines96(author,nonce,body,sent)
  select public.player112(i+9),gen_random_uuid(),'Practice line '||i,now()-i*interval '1 second'
  from generate_series(1,40) i;
analyze academy.players;
analyze academy.lobby_lines96;
analyze auth.users;
create table public.results130(size int, player int primary key, started timestamptz, ended timestamptz, ok boolean);
grant insert on public.results130 to authenticated;
create function public.read130(n int, i int) returns void language plpgsql security invoker as $$
declare t timestamptz; result jsonb; valid boolean;
begin
  perform public.as112(i);
  t:=clock_timestamp();
  begin
    result:=public.academy_chat113('lobby','{"room":"global"}');
    valid:=result->>'room'='global' and jsonb_array_length(result->'items')=40
      and not (result ? 'error') and auth.uid()=md5('test112/'||i)::uuid;
  exception when others then
    valid:=false;
    if i=10 then raise warning 'Load fixture failed: %',sqlerrm; end if;
  end;
  insert into public.results130 values(n,i,t,clock_timestamp(),valid is true);
end $$;
commit;
SQL
} | sql

# Ten psql sessions per wave, distinct test accounts, one transaction per RPC.
# Time the SQL call with validation, excluding connection setup and HTTP.
base=10
for size in 100 500 1000; do
  pids=()
  for worker in {0..9}; do
    sql -v size="$size" -v start="$((base+worker))" -v stop="$((base+size-1))" >/dev/null <<'SQL' &
set role authenticated;
select format('select public.read130(%s,%s)',:size,i) from generate_series(:start,:stop,10) i
\gexec
SQL
    pids+=("$!")
  done
  failed=0
  for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
  sql -v size="$size" <<'SQL'
select json_build_object('lobby_read_players',:size,'sessions',10,'completed',count(*),
  'errors',count(*) filter(where not ok),'elapsed_ms',round(extract(epoch from max(ended)-min(started))*1000,2),
  'p50_ms',round((percentile_cont(0.50) within group(order by extract(epoch from ended-started)*1000))::numeric,2),
  'p95_ms',round((percentile_cont(0.95) within group(order by extract(epoch from ended-started)*1000))::numeric,2))
from public.results130 where size=:size;
SQL
  [[ "$failed" == 0 && "$(sql -c "select count(*) from public.results130 where size=$size and ok")" == "$size" ]]
  base=$((base+size))
done
