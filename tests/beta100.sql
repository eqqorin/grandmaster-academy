-- Disposable PostgreSQL CI instance only. Never run against the Academy project.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
create schema auth;
create schema academy;
create role anon nologin;
create role authenticated nologin;
grant usage on schema auth to anon, authenticated;
create table auth.users (
  id uuid primary key, email_confirmed_at timestamptz, created_at timestamptz,
  deleted_at timestamptz, is_anonymous boolean default false, banned_until timestamptz
);
create table auth.sessions (id uuid primary key, user_id uuid references auth.users);
create table academy.dashboard_admins (user_id uuid primary key);
create table academy.players (id text primary key, handle text);
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select (auth.jwt()->>'sub')::uuid
$$;

\ir ../supabase/migrations/202612210001_beta100.sql
\ir ../supabase/migrations/202612210002_beta_admin_counts.sql

-- Local test identities. 0 is the owner, 1 predates recruitment, 15 is unverified.
insert into auth.users (id, email_confirmed_at, created_at)
select md5('player'||i)::uuid, case when i <> 15 then now() end,
       case when i < 2 then now()-interval '1 day' else clock_timestamp()+interval '1 second' end
from generate_series(0,15) i;
insert into auth.sessions select md5('session'||i)::uuid, md5('player'||i)::uuid from generate_series(0,15) i;
insert into academy.players select 'u:'||md5('player'||i)::uuid, 'Player'||i from generate_series(0,15) i;
insert into academy.dashboard_admins values (md5('player0')::uuid);

create function public.test_identity(i integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object(
    'role','authenticated','sub',md5('player'||i)::uuid,'session_id',md5('session'||i)::uuid
  )::text, true);
end;
$$;
create function public.expect_denied(op text, args jsonb default '{}') returns void language plpgsql as $$
begin
  begin
    perform public.academy_beta100(op,args);
  exception when others then
    return;
  end;
  raise exception 'Unexpected permission to perform %',op;
end $$;

\ir playtest104.sql

\if :{?race}
-- Separate CI connections must be able to see two candidates for the final spot.
update academy_beta.cohort set opened_at=now(),active=true,accepted=9;
insert into academy_beta.applications(applicant,device,level,reason)
  select md5('player'||i)::uuid,'Windows','Advanced','Try the beta test' from generate_series(2,3) i;
insert into academy_beta.rewards(application_id) select id from academy_beta.applications;
commit;
\quit
\endif

set local role anon;
do $$
declare s jsonb := public.academy_beta_status100();
begin
  assert s = '{"state":"closed"}'::jsonb;
  assert not has_column_privilege(current_user,'academy_beta.cohort','accepted','select');
  assert not has_column_privilege(current_user,'academy_beta.cohort','capacity','select');
  assert not has_table_privilege(current_user,'academy_beta.applications','select');
  assert not has_function_privilege(current_user,'public.academy_beta100(text,jsonb)','execute');
end $$;

set local role authenticated;
do $$
declare
  application constant jsonb := '{"device":"iPhone","level":"Beginner","reason":"Try puzzles after playing a match."}';
  s jsonb;
  target jsonb;
  stale jsonb;
begin
  assert not has_table_privilege(current_user,'academy_beta.applications','insert');
  assert not has_table_privilege(current_user,'academy_beta.applications','select');
  assert not has_table_privilege(current_user,'academy_beta.cohort','update');
  assert not has_column_privilege(current_user,'academy_beta.cohort','accepted','select');
  assert not has_column_privilege(current_user,'academy_beta.cohort','capacity','select');
  perform public.test_identity(2);
  perform public.expect_denied('apply',application);
  perform public.expect_denied('open');
  perform public.expect_denied('admin');
  perform public.test_identity(0);
  s := public.academy_beta100('open','{}');
  assert s @> '{"state":"open","capacity":10,"accepted":0,"remaining":10,"pending":0}'::jsonb;
  assert public.academy_beta_status100() = '{"state":"open"}'::jsonb;
  perform public.test_identity(14);
  perform public.expect_denied('apply',application||'{"reason":"x"}'::jsonb);
  perform public.expect_denied('apply',application||'{"device":"bogus"}'::jsonb);
  perform public.expect_denied('apply',application||'{"level":"bogus"}'::jsonb);
  perform public.test_identity(1);
  perform public.expect_denied('apply',application);
  perform public.test_identity(15);
  perform public.expect_denied('apply',application);
  for i in 2..13 loop
    perform public.test_identity(i);
    assert public.academy_beta100('mine','{}') = '{"state":"open","status":null,"eligible":true}'::jsonb;
    s := public.academy_beta100('apply',application);
    assert s = '{"state":"open","status":"pending","eligible":false}'::jsonb;
  end loop;
  perform public.expect_denied('apply',application);
  perform public.test_identity(0);
  s := public.academy_beta100('admin','{}');
  assert s @> '{"pending":12,"remaining":10,"accepted":0}'::jsonb;
  select jsonb_build_object('id',e->>'id') into strict stale
    from jsonb_array_elements(s->'entries') e where e->>'handle' = 'Player13';
  perform public.academy_beta100('pause','{}');
  perform public.expect_denied('accept',stale);
  perform public.test_identity(14);
  perform public.expect_denied('apply',application);
  perform public.test_identity(0);
  s := public.academy_beta100('open','{}');
  for i in 2..12 loop
    select jsonb_build_object('id',e->>'id') into strict target
      from jsonb_array_elements(s->'entries') e where e->>'handle' = ('Player'||i);
    perform public.test_identity(i);
    perform public.expect_denied('accept',target);
    perform public.test_identity(0);
    if i = 2 then
      s := public.academy_beta100('decline',target);
      assert s @> '{"remaining":10,"pending":11}'::jsonb;
    else
      s := public.academy_beta100('accept',target);
      assert (s->>'accepted')::int = i-2 and (s->>'remaining')::int = 12-i;
    end if;
    perform public.expect_denied('accept',target);
    perform public.expect_denied('decline',target);
  end loop;
  assert s @> '{"state":"full","accepted":10,"remaining":0,"pending":0}'::jsonb;
  assert jsonb_array_length(s->'entries') = 10;
  perform public.expect_denied('accept',stale);
  perform public.expect_denied('open');
  perform public.test_identity(14);
  perform public.expect_denied('apply',application);
  perform public.test_identity(3);
  assert public.academy_beta100('mine','{}')->>'status' = 'accepted';
  perform public.test_identity(2);
  assert public.academy_beta100('mine','{}')->>'status' = 'declined';
  perform public.test_identity(13);
  assert public.academy_beta100('mine','{}')->>'status' = 'not_selected';
end $$;
-- Account deletion must not put an approved seat back into circulation.
reset role;
delete from auth.sessions where user_id = md5('player3')::uuid;
delete from auth.users where id = md5('player3')::uuid;
set local role anon;
do $$
begin
  assert public.academy_beta_status100() = '{"state":"full"}'::jsonb;
end $$;
rollback;
