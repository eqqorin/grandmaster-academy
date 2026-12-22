-- Disposable PostgreSQL or PGlite only. No real profiles, payments or sessions.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema academy;
create schema academy_beta;
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create function public.as115(i int, session_no int default null) returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('role','authenticated',
    'sub',md5('person'||i)::uuid,'session_id',md5('session'||coalesce(session_no,i))::uuid)::text,true)
$$;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
 created_at timestamptz, deleted_at timestamptz, is_anonymous boolean, banned_until timestamptz);
create table auth.sessions(id uuid primary key, user_id uuid);
create table academy.dashboard_admins(user_id uuid primary key);
create table academy.players(id text primary key, handle text);
create table academy.games(w text,b text,rated boolean,result text,moves text[],stamp timestamptz);
create function academy_beta.eligible_game(g academy.games,actor text,since_time timestamptz) returns boolean
language sql immutable set search_path='' as $$
  select actor in ((g).w,(g).b) and (g).w<>(g).b and (g).rated is false
    and (g).result in ('1-0','0-1','1/2-1/2') and cardinality((g).moves)>0 and (g).stamp>=since_time
$$;
create table academy_beta.cohort(singleton boolean primary key,capacity int,accepted int,opened_at timestamptz,availability text);
create table academy_beta.applications(id uuid primary key, applicant uuid unique, submitted timestamptz,
  device text, level text, reason text, status text, decided_at timestamptz);
create table academy_beta.rewards(application_id uuid primary key,stage text,reviewed_game uuid,puzzles text[],
  feedback text,title text,destination text,submitted_at timestamptz,approved_at timestamptz);
create table academy_beta.payments(application_id uuid primary key,recipient_key bytea,started_at timestamptz,
  reference text,amount_cents int,recorded_at timestamptz);
alter table academy_beta.applications enable row level security;
alter table academy_beta.rewards enable row level security;
alter table academy_beta.payments enable row level security;
alter table academy_beta.cohort enable row level security;

insert into auth.users
  select md5('person'||i)::uuid,'private@example.test',case when i<>13 then now() end,
     now()-case when i in (0,1) then interval '3 days' else interval '1 day' end,
     case when i=12 then now() end,i=14,null from generate_series(0,14) i;
insert into auth.sessions select md5('session'||i)::uuid,md5('person'||i)::uuid from generate_series(0,14) i;
insert into academy.dashboard_admins values(md5('person0')::uuid);
insert into academy.players select 'u:'||md5('person'||i)::uuid,'Player'||i from generate_series(0,14) i where i<>2;
insert into academy_beta.cohort values(true,10,8,now()-interval '2 days','open');
insert into academy_beta.applications
  select md5('app'||i)::uuid,md5('person'||i)::uuid,now()-interval '12 hours','iPhone','Beginner',
      'I want to test puzzles. private@example.test',case i when 3 then 'pending' when 4 then 'declined' else 'accepted' end,
      case when i<>3 then now()-interval '10 hours' end from generate_series(3,10) i;
insert into academy_beta.rewards
  select md5('app'||i)::uuid,case i when 7 then 'review' when 8 then 'ready' when 9 then 'sending'
     when 10 then 'paid' else 'active' end,case when i>=7 then gen_random_uuid() end,
     case when i>=7 then '{a,b,c,d,e}'::text[] else '{a,b}'::text[] end,
     case when i>=7 then 'Great puzzles! private@example.test' end,case when i>=7 then 'Royal Scout' end,
     'payout@example.test',case when i>=7 then now()-interval '3 hours' end,
     case when i>=8 then now()-interval '2 hours' end from generate_series(3,10) i;
-- Payments 20 and 21 outlive deleted accounts.
insert into academy_beta.payments
  select md5('app'||i)::uuid,'secret123'::bytea,now()-interval '1 hour',
    case when i%2=0 then 'TESTRECEIPT'||i end,500,case when i%2=0 then now() end
    from unnest(array[9,10,20,21]) i;
insert into academy.games values
 ('u:'||md5('person5')::uuid,'rival',false,'1-0','{a2a3}',now()),
 ('u:'||md5('person6')::uuid,'rival',true,'0-1','{a2a3}',now()),
 ('u:'||md5('person6')::uuid,'rival',false,'0-1','{a2a3}',now()-interval '2 days');

\ir ../supabase/migrations/202612210014_beta115.sql

set local role authenticated;
do $$
declare x jsonb;
begin
  assert not has_function_privilege('anon','public.academy_beta_dashboard115(text,text,integer)','execute');
  assert not has_schema_privilege('anon','academy_beta_view115','usage');
  assert not has_schema_privilege('authenticated','academy_beta','usage');
  -- Missing identity, ordinary account, and mismatched session.
  begin perform public.academy_beta_dashboard115(); assert false; exception when insufficient_privilege then null; end;
  perform public.as115(1);
  begin perform public.academy_beta_dashboard115(); assert false; exception when insufficient_privilege then null; end;
  perform public.as115(0,1);
  begin perform academy_beta_view115.dashboard('all','',1); assert false; exception when insufficient_privilege then null; end;
  perform public.as115(0);
  x:=public.academy_beta_dashboard115();
  assert x->>'matched'='13' and x->>'state'='open' and x->>'accepted'='8',x;
  assert x->'counts'='{"registered":10,"applied":8,"pending":1,"enrolled":6,"completed":6,"feedback":4,
    "review":1,"ready":1,"sending":2,"paid":2,"paidCents":1000}'::jsonb, x;
  assert x::text !~* '(@|TESTRECEIPT|secret123|recipient_key|destination|reference|[a-f0-9]{8}-[a-f0-9]{4}-)',x;
  x:=public.academy_beta_dashboard115('pending');
  assert x->>'matched'='1' and x#>>'{items,0,handle}'='Player3' and x#>'{items,0,stage}' is null,x;
  x:=public.academy_beta_dashboard115('none');
  assert x->>'matched'='3' and x#>>'{counts,pending}'='1',x;
  x:=public.academy_beta_dashboard115('older');
  assert x->>'matched'='1' and x#>>'{items,0,handle}'='Player1',x;
  x:=public.academy_beta_dashboard115('active','pLAyer5');
  assert x#>'{items,0}' @> '{"game":true,"reviewed":false,"puzzles":2}'::jsonb,x;
  assert public.academy_beta_dashboard115('active','Player6')#>>'{items,0,game}'='false';
  x:=public.academy_beta_dashboard115('feedback','Player7');
  assert x#>'{items,0}' @> '{"game":true,"reviewed":true,"puzzles":5,"title":"Royal Scout","feedback":"Great puzzles! [email removed]"}'::jsonb,x;
  x:=public.academy_beta_dashboard115('paid');
  assert x->>'matched'='2' and x->'items' @> '[{"closed":true,"paidCents":500}]'::jsonb,x;
  assert public.academy_beta_dashboard115('all','%')->'items'='[]'::jsonb;
  begin perform public.academy_beta_dashboard115('accept'); assert false; exception when invalid_parameter_value then null; end;
  begin perform public.academy_beta_dashboard115('all','',0); assert false; exception when invalid_parameter_value then null; end;
end $$;
reset role;
update academy_beta.cohort set availability='full',accepted=capacity;
insert into auth.users(id,created_at,email_confirmed_at)
  select md5('extra'||i)::uuid,now(),now() from generate_series(1,5) i;
set local role authenticated;
select public.as115(0);
do $$
declare x jsonb;
begin
  x:=public.academy_beta_dashboard115('not_selected');
  assert x->>'matched'='1' and x#>>'{counts,pending}'='0',x;
  x:=public.academy_beta_dashboard115('all','',999);
  assert x->>'page'='2' and x->>'matched'='18' and jsonb_array_length(x->'items')=3,x;
end $$;
reset role;
update auth.users set banned_until=now()+interval '1 day' where id=md5('person0')::uuid;
set local role authenticated;
do $$ begin
  begin perform public.academy_beta_dashboard115(); assert false; exception when insufficient_privilege then null; end;
end $$;
rollback;
