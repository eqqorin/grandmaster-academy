-- For an empty, disposable PostgreSQL 16 database only.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
set local time zone 'America/Los_Angeles';
create schema academy;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema academy to anon, authenticated, service_role;
-- Simulate permissive defaults to ensure the migration removes them.
alter default privileges in schema academy grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
\ir ../supabase/migrations/20261222013400_reviewer.sql

do $$
declare
  who text;
  priv text;
begin
  assert (select relrowsecurity from pg_class where oid = 'academy.reviewer_pass134'::regclass);
  assert (select provolatile = 'v' and prosecdef from pg_proc
          where oid = 'public.academy_reviewer134(text)'::regprocedure);
  foreach who in array array['anon', 'authenticated', 'service_role'] loop
    foreach priv in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
      assert not has_table_privilege(who, 'academy.reviewer_pass134', priv);
    end loop;
    assert has_function_privilege(who, 'public.academy_reviewer134(text)', 'EXECUTE') = (who = 'anon');
  end loop;
end
$$;

-- The invalid strings also have matching digests to test validation independently.
insert into academy.reviewer_pass134(pass_hash, expires_at)
select sha256(convert_to(value, 'UTF8')), now() + interval '14 days'
from unnest(array[repeat('ab',32), repeat('AB',32), repeat('g',64), repeat('a',63),
                  repeat('a',65), repeat('x',64), '']) as t(value);
insert into academy.reviewer_pass134(pass_hash, expires_at)
values (sha256(convert_to(repeat('ef',32), 'UTF8')), now() - interval '1 second');

set local role anon;
do $$
declare
  profile jsonb;
  sample text;
  i integer;
begin
  begin
    perform 1 from academy.reviewer_pass134;
    raise exception 'pass table can be read by a visitor';
  exception when insufficient_privilege then null;
  end;
  assert public.academy_reviewer134(null) is null;
  assert public.academy_reviewer134('') is null;
  assert public.academy_reviewer134(repeat('AB',32)) is null;
  assert public.academy_reviewer134(repeat('g',64)) is null;
  assert public.academy_reviewer134(repeat('a',63)) is null;
  assert public.academy_reviewer134(repeat('a',65)) is null;
  assert public.academy_reviewer134(repeat('ff',32)) is null;
  assert public.academy_reviewer134(repeat('ef',32)) is null;

  profile := public.academy_reviewer134(pass => repeat('ab',32));
  assert profile is not null and profile->>'name' = 'ChessDir Reviewer';
  assert profile - array['name','expires_at','server_time','games'] = '{}'::jsonb;
  assert (profile->>'expires_at')::timestamptz = now() + interval '14 days';
  assert (profile->>'server_time')::timestamptz between now() and clock_timestamp();
  assert jsonb_array_length(profile->'games') = 3;
  for i in 0..2 loop
    sample := profile->'games'->i->>'pgn';
    assert profile->'games'->i = jsonb_build_object('pgn', sample);
    assert position('[White "ChessDir Reviewer"]' in sample) > 0;
    assert position('[Black "Demo Black"]' in sample) = 0;
    assert position('[Round "' || (i+1)::text || '"]' in sample) > 0;
    assert sample like '%' || (array['1-0','0-1','1/2-1/2'])[i+1];
  end loop;
  assert public.academy_reviewer134(repeat('ab',32))->'games' = profile->'games';
  assert current_setting('response.headers')::jsonb @> '[{"Cache-Control":"private, no-store"}]'::jsonb;
end
$$;
reset role;
delete from academy.reviewer_pass134 where pass_hash = sha256(convert_to(repeat('ab',32), 'UTF8'));
set local role anon;
do $$
begin
  assert public.academy_reviewer134(repeat('ab',32)) is null;
end
$$;
rollback;
\echo Reviewer database checks passed
