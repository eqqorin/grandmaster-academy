-- Disposable database only. Test the production migration with two synthetic owners.
begin;
set local plpgsql.check_asserts = on;
create schema academy;
create schema auth;
create schema gma_access;
create role authenticated nologin;
create role anon nologin;
grant usage on schema academy, auth to authenticated;
create table auth.users(id uuid primary key);
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
create function auth.uid() returns uuid language sql as $$select current_setting('fixture.player')::uuid$$;
create function gma_access.valid_user() returns boolean language sql as $$select current_setting('fixture.active')::boolean$$;
\ir ../supabase/boards280.sql
create schema realtime;
create table realtime.notices(payload jsonb, event text, topic text, private boolean);
create function realtime.send(jsonb,text,text,boolean) returns void language sql as
 $$insert into realtime.notices values ($1,$2,$3,$4)$$;
\ir ../supabase/live-boards282.sql
set local role authenticated;
set local fixture.player='00000000-0000-4000-8000-000000000001';
set local fixture.active='true';
do $$
declare
 a uuid:=auth.uid(); b uuid:='00000000-0000-4000-8000-000000000002';
 id uuid:=gen_random_uuid(); r1 uuid:=gen_random_uuid(); r2 uuid:=gen_random_uuid();
 data jsonb:='{"kind":"arena","start":"7k/8/8/8/8/8/R7/4K3 w - - 0 1","moves":["a2a3"],"fen":"7k/8/8/8/8/R7/8/4K3 b - - 1 1"}';
 denied boolean:=false;
begin
 assert not has_table_privilege('authenticated','academy.boards280','SELECT');
 assert not has_function_privilege('anon','public.academy_board280(uuid,uuid,uuid,uuid,jsonb)','EXECUTE');
 assert public.academy_board280(a)='[]'::jsonb;
 assert public.academy_board280(a,id,null,r1,data)->>'ack'=r1::text;
 assert public.academy_board280(a,id,null,r1,data)->>'ack'=r1::text;
 assert public.academy_board280(a,id)->0->'board'=data;
 assert public.academy_board280(a,id,r1)->0=jsonb_build_object('id',id,'rev',r1);
 assert public.academy_board280(a,id,r2)->0->'board'=data;
 assert public.academy_board280(a,id,null,r2,data)->>'conflict'='true';
 assert public.academy_board280(a,id,r1,r2,data)->>'ack'=r2::text;
 assert public.academy_board280(a,id,r1,gen_random_uuid())->>'conflict'='true';
 perform set_config('fixture.player',b::text,true);
 assert public.academy_board280(b,id)='[]'::jsonb;
 begin perform public.academy_board280(a,id);exception when raise_exception then denied:=true;end;
 assert denied;
 perform set_config('fixture.player',a::text,true);
 assert public.academy_board280(a,id,r2,gen_random_uuid())->>'ack' is not null;
 assert public.academy_board280(a)='[]'::jsonb;
 assert public.academy_board280(a,id,null,r1,data||'{"finished":true}'::jsonb)->>'ack'=r1::text;
 assert public.academy_board280(a)='[]'::jsonb;
 assert public.academy_board280(a,id)->0->'board'->>'finished'='true';
 denied:=false;
 perform set_config('fixture.active','false',true);
 begin perform public.academy_board280(a);exception when raise_exception then denied:=true;end;
 assert denied;
end $$;
reset role;
do $$begin
 assert (select count(*)=4 and bool_and(payload='{}'::jsonb and event='refresh' and topic like 'practice282-%' and not private) from realtime.notices);
end $$;
rollback;
\echo Private board handoff checks passed
