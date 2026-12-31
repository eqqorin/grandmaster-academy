-- Disposable Postgres only.
begin;
create role anon;
create role authenticated;
create role service_role;
create schema gma_next;
create schema gma_access;
create schema auth;
create schema academy;
create table auth.users(id uuid primary key);
insert into auth.users values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
create function auth.uid() returns uuid language sql as $$select '00000000-0000-4000-8000-000000000001'::uuid$$;
create function gma_access.valid_user() returns boolean language sql as $$select true$$;
create function gma_next.adult265(uuid) returns boolean language sql as $$select true$$;
create table academy.games(id serial,stamp timestamptz,w text,b text,kind text,rated boolean,seconds int,inc int,result text);
\ir ../database/cup348.sql
do $$
declare
  wk date:=date_trunc('week',statement_timestamp() at time zone 'UTC')::date;
  args jsonb:=jsonb_build_object('owner',auth.uid(),'week',wk);
  a text:='u:'||auth.uid(); b text:='u:00000000-0000-4000-8000-000000000002';
  s jsonb; saved text; t timestamptz:=statement_timestamp();
begin
  assert not has_function_privilege('anon','public.academy_cup348(text,jsonb)','execute');
  assert not has_table_privilege('authenticated','gma_next.cup348','select');
  s:=public.academy_cup348('join',args);
  saved:=s->>'alias';
  assert s->>'joined'='true' and s->'leaders'='[]'::jsonb;
  insert into gma_next.cup348(week,player) values(wk,substr(b,3)::uuid);
  insert into academy.games(stamp,w,b,kind,rated,seconds,inc,result) values
   (t-interval '1 second',a,b,'queue',true,300,3,'0-1'),
   (t,a,b,'friend',true,300,3,'1-0'),(t,a,b,'queue',false,300,3,'1-0'),
   (t,a,b,'queue',true,600,0,'1-0'),(t,a,b,'queue',true,300,3,null),
   (t,b,a,'queue',true,300,3,'0-1'),(t,a,b,'queue',true,300,3,'0-1');
  s:=public.academy_cup348('read',args);
  assert s#>>'{mine,points}'='2' and s#>>'{mine,games}'='1' and s#>>'{leaders,1,points}'='0';
  assert position(auth.uid()::text in s::text)=0;
  delete from academy.games where result is null;
  s:=public.academy_cup348('withdraw',args);
  assert jsonb_array_length(s->'leaders')=1 and s->'mine'='null'::jsonb;
  s:=public.academy_cup348('join',args);
  assert s->>'alias'=saved and s#>>'{mine,points}'='2';
  insert into academy.games(stamp,w,b,kind,rated,seconds,inc,result)
    select t,a,'u:'||gen_random_uuid(),'queue',true,300,3,'1/2-1/2' from generate_series(1,12);
  s:=public.academy_cup348('read',args);
  assert s#>>'{mine,games}'='10' and s#>>'{mine,points}'='11';
  begin
    perform public.academy_cup348('withdraw',args||jsonb_build_object('week',wk-7));
    raise exception 'Stale submission accepted';
  exception when raise_exception then assert sqlerrm='Refresh this week'; end;
  begin
    perform public.academy_cup348('read',args||jsonb_build_object('owner',substr(b,3)));
    raise exception 'Wrong profile accepted';
  exception when raise_exception then assert sqlerrm='Sign in again'; end;
end $$;
create or replace function gma_next.adult265(uuid) returns boolean language sql as $$select false$$;
do $$
declare
 args jsonb:=jsonb_build_object('owner',auth.uid(),'week',date_trunc('week',statement_timestamp() at time zone 'UTC')::date);
 s jsonb;
begin
 s:=public.academy_cup348('read',args);
 assert s->'leaders'='[]'::jsonb and s->>'joined'='false';
 begin
   perform public.academy_cup348('join',args);
   raise exception 'Ineligible entry accepted';
 exception when raise_exception then assert sqlerrm='Not eligible'; end;
end $$;
rollback;
