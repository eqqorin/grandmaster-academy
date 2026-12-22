-- Disposable PostgreSQL or PGlite database only. All fixtures roll back.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
set local time zone 'Pacific/Auckland';
create schema auth;
create schema academy;
create role anon nologin;
create role authenticated nologin;
grant usage on schema auth,academy to authenticated;
create table auth.users (
  id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,
  is_anonymous boolean default false,banned_until timestamptz
);
create table academy.players(id text primary key,handle text unique,created_at timestamptz);
create table academy.dashboard_admins(user_id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create function public.as115(i int) returns void language sql as $$
  select set_config('request.jwt.claim.sub',md5('member115/'||i)::uuid::text,true)
$$;
create function public.player115(i int) returns text language sql immutable as $$
  select 'u:'||md5('member115/'||i)::uuid::text
$$;
create function public.utc115() returns date language sql stable as $$
  select (now() at time zone 'UTC')::date
$$;

\ir ../supabase/migrations/202612210013_analytics115.sql
insert into auth.users(id,email_confirmed_at)
select md5('member115/'||n)::uuid,now() from generate_series(1,14) n;
insert into academy.players
select player115(n),'TestHandle'||n,now()-make_interval(days=>age)
from (values(1,100),(2,0),(3,10),(4,10),(5,10),(6,1),(7,105),(8,4),(9,140),
            (10,0),(11,0),(12,0),(13,0)) as x(n,age);
insert into academy.dashboard_admins values (md5('member115/1')::uuid);
update auth.users set email_confirmed_at=null where id=md5('member115/10')::uuid;
update auth.users set banned_until=now()+interval '1 day' where id=md5('member115/11')::uuid;
update auth.users set is_anonymous=true where id=md5('member115/12')::uuid;
update auth.users set deleted_at=now() where id=md5('member115/13')::uuid;

do $$ begin
  assert not has_function_privilege('anon','public.academy_analytics115(text,jsonb)','execute');
  assert not has_function_privilege('anon','academy.analytics115(text,jsonb)','execute');
  assert not has_table_privilege('authenticated','academy.usage115','select,insert,update,delete');
  assert not has_table_privilege('authenticated','academy.usage_window115','select,insert,update,delete');
  assert (select bool_and(relrowsecurity) from pg_class where oid in
          ('academy.usage115'::regclass,'academy.usage_window115'::regclass));
end $$;

set local role authenticated;
do $$
declare result jsonb; i int;
begin
  begin
    perform public.academy_analytics115('track','{"feature":"active"}');
    assert false,'missing JWT accepted';
  exception when insufficient_privilege then null; end;
  for i in 10..13 loop
    perform as115(i);
    begin
      perform public.academy_analytics115('track','{"feature":"active"}');
      assert false,'ineligible account accepted';
    exception when insufficient_privilege then null; end;
  end loop;
  perform as115(14);
  assert public.academy_analytics115('track','{"feature":"active"}')='false'::jsonb;
  perform as115(1);
  assert public.academy_analytics115('track','{"feature":"active"}')='false'::jsonb;
  result:=public.academy_analytics115('report','{"days":90}');
  assert result->>'from'=utc115()::text and result->>'active'='0' and result->'features'='[]'::jsonb;
  begin
    perform public.academy_analytics115('report','{"days":120}');
    assert false,'unbounded report allowed';
  exception when invalid_parameter_value then null; end;
  perform as115(2);
  begin
    perform public.academy_analytics115('report','{"days":7}');
    assert false,'non-admin read aggregate data';
  exception when insufficient_privilege then null; end;
  begin
    perform public.academy_analytics115('track','{"feature":"active","day":"1990-01-01","player":"u:other"}');
    assert false,'spoofed fields accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.academy_analytics115('track','{"feature":"arbitrary_text"}');
    assert false,'unknown feature accepted';
  exception when check_violation then null; end;
  assert public.academy_analytics115('track','{"feature":"active"}')='true'::jsonb;
  perform public.academy_analytics115('track','{"feature":"active"}');
  perform public.academy_analytics115('track','{"feature":"weekly"}');
end $$;
reset role;
do $$ begin
  assert (select count(*)=2 and bool_and(player=player115(2) and day=utc115()) from academy.usage115);
end $$;
update academy.usage_window115 set started=now()-interval '100 days', pruned=utc115()-1;
insert into academy.usage115
  select player115(n),utc115()-ago,feature from (values
  (1,0,'active'), -- A former member who became an administrator is excluded.
  (3,10,'puzzles'),(3,9,'active'),(3,3,'weekly'),(3,0,'weekly'),
  (4,10,'match'),(5,10,'online'),(5,9,'active'),
  (6,1,'youtube'),(6,0,'match'),
  (7,70,'practice'),(7,0,'practice'),(8,0,'active'),(9,90,'active')
  ) x(n,ago,feature);
set local role authenticated;
do $$
declare result jsonb;
begin
  perform as115(1);
  result:=public.academy_analytics115('report','{"days":30}');
  assert result @> '{"active":7,"today":5,"returning":4,"new":5,"started":3,"back":2,
    "eligible1":3,"back1":2,"eligible7":3,"back7":1}'::jsonb, result::text;
  assert result->'features' @> '[{"code":"weekly","players":2},{"code":"match","players":2}]'::jsonb;
  assert result::text not like '%TestHandle%' and result::text not like '%u:%';
  assert result->>'from'=(utc115()-29)::text and result->>'to'=utc115()::text;
  result:=public.academy_analytics115('report','{"days":7}');
  assert result @> '{"active":5,"returning":3,"new":2,"started":1,"eligible1":0,"eligible7":0}'::jsonb;
  result:=public.academy_analytics115('report','{"days":1}');
  assert result @> '{"active":5,"returning":3,"new":1,"started":0,"eligible1":0,"eligible7":0}'::jsonb;
  result:=public.academy_analytics115('report','{"days":90}');
  assert result->>'active'='7' and result->>'from'=(utc115()-89)::text;
end $$;
reset role;
delete from academy.players where id=player115(3);
do $$ begin
  assert not exists(select from academy.usage115 where player=player115(3));
  assert not exists(select from academy.usage115 where day<=utc115()-90);
end $$;
rollback;

\ir retention125.sql
