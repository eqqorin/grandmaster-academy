-- Run only in a disposable PostgreSQL database.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts=on;
create schema auth;
create schema academy;
create schema academy_shorts;
create role anon nologin;
create role authenticated nologin;
grant usage on schema auth,academy to authenticated;
create table auth.users(id uuid primary key, email_confirmed_at timestamptz,deleted_at timestamptz,
  is_anonymous boolean default false,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('test113.uid',true),'')::uuid
$$;
create function public.as113(i int) returns void language sql as $$
  select set_config('test113.uid',md5(i::text)::uuid::text,true)
$$;
create table academy.players(id text primary key,handle text unique);
create table academy.connections(src text,dst text,blocked boolean default false,primary key(src,dst));
create table academy.rush_bank(id text primary key,fen text,line text[]);
create table academy_shorts.posts(day date,fen text);
create table academy.dm112(
  id uuid primary key,sender text,recipient text,nonce uuid,kind text check(kind in('text','duel')),
  ref text,body text,sent timestamptz default clock_timestamp(),reported boolean default false,
  unique(sender,nonce),foreign key(sender,recipient) references academy.connections(src,dst) on delete cascade,
  foreign key(recipient,sender) references academy.connections(src,dst) on delete cascade
);
create function academy.consume(text,integer,interval) returns boolean language sql as $$ select true $$;
insert into auth.users(id,email_confirmed_at) select md5(i::text)::uuid,case when i<4 then now() end from generate_series(1,4)i;
insert into academy.players select 'u:'||md5(i::text)::uuid,'Player'||i from generate_series(1,4)i;
insert into academy.connections(src,dst) select 'u:'||md5(a::text)::uuid,'u:'||md5(b::text)::uuid
 from (values (1,2),(2,1),(3,1),(1,4),(4,1))x(a,b);
insert into academy.rush_bank values
  ('0000H','ranked','{d5g2}'),('0008Q','8/5R2/1p2P3/p4r2/P6p/1P3Pk1/4K3/8 b - - 2 64','{f5e5,e2f1,e5e6}');
insert into academy_shorts.posts values((now() at time zone 'America/Los_Angeles')::date,'ranked');

\ir ../supabase/migrations/202612210010_duel113.sql

set local role authenticated;
do $$
declare
  c jsonb:=jsonb_build_object('handle','Player2','nonce',gen_random_uuid());
  k jsonb; r jsonb;
begin
  assert not has_table_privilege('authenticated','academy.duels113','select');
  assert not has_table_privilege('authenticated','academy.duel_runs113','update');
  assert not has_function_privilege('anon','public.academy_duel113(text,jsonb)','execute');
  perform public.as113(1);
  assert public.academy_duel113('create',c||'{"handle":"Player1"}')->>'error'='unavailable';
  assert public.academy_duel113('create',c||'{"handle":"Player3"}')->>'error'='unavailable';
  assert public.academy_duel113('create',c||'{"handle":"Player4"}')->>'error'='unavailable';
  k:=public.academy_duel113('create',c);
  assert k ? 'id' and not (k?'fen');
  assert public.academy_duel113('create',c)=k;
  perform set_config('test113.duel',k::text,true);
  perform public.as113(3);
  assert public.academy_duel113('start',k)->>'error'='unavailable';
  perform public.as113(1);
  r:=public.academy_duel113('open',k);
  assert r#>>'{me,state}'='ready' and not (r->'me'?'fen');
  assert public.academy_duel113('move',k||'{"ply":0,"uci":"f5e5"}')->>'error'='invalid';
  r:=public.academy_duel113('start',k);
  assert r#>>'{me,state}'='playing' and r#>>'{me,fen}' like '8/5R2/%' and r#>'{me,moves}'='[]'::jsonb;
  r:=public.academy_duel113('move',k||'{"ply":0,"uci":"f5e5"}');
  assert r#>'{me,moves}'='["f5e5","e2f1"]'::jsonb;
  assert public.academy_duel113('move',k||'{"ply":0,"uci":"a2a3"}')#>>'{me,state}'='playing';
  assert public.academy_duel113('start',k)#>'{me,moves}'=r#>'{me,moves}';
  r:=public.academy_duel113('move',k||'{"ply":2,"uci":"e5e6","ms":-1}');
  assert r#>>'{me,state}'='solved' and (r#>>'{me,ms}')::int>0 and r->>'winner'='pending';
  assert public.academy_duel113('start',k)=r;
  perform public.as113(2);
  r:=public.academy_duel113('open',k);
  assert not (r->'me'?'fen') and r#>>'{friend,state}'='solved' and not (r->'friend'?'moves');
  assert public.academy_duel113('start',k)#>>'{me,fen}' like '8/5R2/%';
  r:=public.academy_duel113('move',k||'{"ply":0,"uci":"f5f4"}');
  assert r#>>'{me,state}'='missed' and r->>'winner'='friend';
  assert public.academy_duel113('move',k||'{"ply":0,"uci":"f5e5"}')=r;
  perform public.as113(1);
  assert public.academy_duel113('open',k)->>'winner'='me';
end $$;
reset role;
do $$
declare k jsonb:=current_setting('test113.duel')::jsonb;
begin
  assert (select count(*) from academy.dm112 where kind='duel' and ref=id::text)=1;
  assert (select count(*) from academy.duel_runs113)=2;
  update academy.duel_runs113 set ms=1200,failed=false;
  assert public.academy_duel113('open',k)->>'winner'='draw';
  update academy.duel_runs113 set ms=900 where player='u:'||md5('2')::uuid;
  assert public.academy_duel113('open',k)->>'winner'='friend';
  update academy.duel_runs113 set ms=null,started=clock_timestamp()-interval '31 seconds';
  assert public.academy_duel113('start',k)#>>'{me,state}'='expired';
  assert public.academy_duel113('open',k)->>'winner'='none';
  update academy.connections set blocked=true where src='u:'||md5('1')::uuid;
  assert public.academy_duel113('open',k)->>'error'='unavailable';
  delete from academy.connections;
  assert not exists(select from academy.duels113);
  assert not exists(select from academy.duel_runs113);
end $$;
rollback;

-- Run the independent launch suite after the duel transaction rolls back.
\ir launch294.sql
