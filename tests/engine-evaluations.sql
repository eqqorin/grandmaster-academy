-- Disposable PostgreSQL only. Run with psql -f tests/engine-evaluations.sql.
\set ON_ERROR_STOP on
begin;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema academy;
create schema gma_access;
grant usage on schema academy to authenticated;
create function auth.uid() returns uuid language sql as
  $$select nullif(current_setting('test.actor',true),'')::uuid$$;
create function gma_access.valid_user() returns boolean language sql as
  $$select current_setting('test.valid',true)='yes'$$;
create function academy.consume(text,integer,interval) returns boolean language sql as
  $$select current_setting('test.quota',true)='yes'$$;

\ir ../supabase/migrations/20261231103611_engine_evaluations.sql

set local role anon;
do $$
begin
  perform public.log_engine_evaluation(null,null,null,null,null,null,null,null);
  raise exception 'guest write unexpectedly accepted';
exception when insufficient_privilege then null;
end $$;
set local role authenticated;
set local test.actor = '00000000-0000-4000-8000-000000000351';
set local test.valid = 'no';
set local test.quota = 'yes';
do $$
declare
  initial text := 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  variant text := 'Stockfish 19 Lite';
  moves text[] := array['e2e4','e7e5'];
begin
  begin
    perform public.log_engine_evaluation(initial,variant,12,3,40,null,moves,'e2e4');
    raise exception 'unverified session accepted';
  exception when insufficient_privilege then null; end;
  perform set_config('test.valid','yes',true);
  for i in 1..2 loop
    assert public.log_engine_evaluation(initial,variant,12,3,40,null,moves,'e2e4');
  end loop;
  assert public.log_engine_evaluation('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1',
    'Stockfish 19 Full',8,1,null,1,array['f7f8'],'f7f8');
  begin
    perform 1 from academy.engine_evaluations;
    raise exception 'read access unexpectedly granted';
  exception when insufficient_privilege then null; end;
  begin
    insert into academy.engine_evaluations default values;
    raise exception 'direct write unexpectedly granted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.log_engine_evaluation(initial,variant,12,3,40,null,moves,'d2d4');
    raise exception 'mismatched root accepted';
  exception when check_violation then null; end;
  begin
    perform public.log_engine_evaluation(initial,variant,12,3,40,1,moves,'e2e4');
    raise exception 'two score types accepted';
  exception when check_violation then null; end;
  begin
    perform public.log_engine_evaluation(initial,variant,12,3,40,null,array['e2e4','a2a9'],'e2e4');
    raise exception 'malformed PV accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.log_engine_evaluation(replace(initial,'/8/','/7/'),variant,12,3,40,null,moves,'e2e4');
    raise exception 'short rank accepted';
  exception when invalid_parameter_value then null; end;
  perform set_config('test.quota','no',true);
  assert not public.log_engine_evaluation(initial,variant,12,3,50,null,moves,'e2e4');
end $$;
reset role;
do $$
begin
  assert (select count(*) from academy.engine_evaluations) = 2;
  assert exists(select from academy.engine_evaluations where best_move='e2e4' and score_cp=40 and mate_in is null);
  assert exists(select from academy.engine_evaluations where best_move='f7f8' and score_cp is null and mate_in=1);
end $$;
rollback;
