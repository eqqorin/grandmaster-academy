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

-- Local test identities. 0 is the owner, 1 predates recruitment, 15 is unverified.
insert into auth.users (id, email_confirmed_at, created_at)
select md5('player'||i)::uuid, case when i <> 15 then now() end,
       case when i < 2 then now()-interval '1 day' else clock_timestamp()+interval '1 second' end
from generate_series(0,15) i;
insert into auth.sessions select md5('session'||i)::uuid, md5('player'||i)::uuid from generate_series(0,15) i;
create function public.test_identity(i integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object(
    'role','authenticated','sub',md5('player'||i)::uuid,'session_id',md5('session'||i)::uuid
  )::text, true);
end;
$$;


grant usage on schema academy to authenticated;
alter table academy.players add column rating integer default 200;
create unique index unique_handle on academy.players(lower(handle));
create table academy.reserved_handles (owner_id uuid primary key, handle text);
create table academy.connections (
  src text references academy.players(id) on delete cascade,
  dst text references academy.players(id) on delete cascade,
  blocked boolean not null default false, primary key(src,dst), check(src<>dst)
);
create function academy.blocked_pair(a text,b text) returns boolean language sql stable as $$
  select exists(select from academy.connections where blocked and ((src=a and dst=b) or (src=b and dst=a)))
$$;

-- Minimal copy of the pre-migration manual follow guard.
create function academy.academy_social(actor text,task text,payload jsonb) returns jsonb
language plpgsql set search_path='' as $$
begin
  if (select count(*) from academy.connections where src=actor and not blocked)>=100 then raise exception 'Follow limit reached'; end if;
  return '{"ok":true}';
end $$;

-- Fixture of the verified signup path, including duplicate profile retries.
CREATE OR REPLACE FUNCTION public.academy_membership()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('verified',true,'handle',p.handle,'reserved',r.handle)
  from auth.users u left join academy.players p on p.id='u:'||u.id::text
  left join academy.reserved_handles r on r.owner_id=u.id
  where u.id=auth.uid() and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
$function$
;
CREATE OR REPLACE FUNCTION public.academy_first_profile(player_name text, starting_rating integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid();
begin
 if public.academy_membership() is null or starting_rating is null or starting_rating not in(400,800,1200,1600)
    or player_name is null or player_name !~ '^[a-zA-Z][a-zA-Z0-9_]{2,19}$' or lower(player_name) like 'guest%'
    or exists(select from academy.reserved_handles where lower(handle)=lower(player_name) and owner_id<>uid) then return false; end if;
 -- The unique player key and clock seed trigger commit together. No rating updates here.
 insert into academy.players(id,handle,rating) values('u:'||uid::text,player_name,starting_rating)
 on conflict do nothing;
 if not found then return false; end if;
 delete from academy.reserved_handles where owner_id=uid;
 return true;
end $function$
;
insert into academy.players(id,handle) values
  ('u:'||md5('player0')::uuid,'Eqqo'), ('u:'||md5('player1')::uuid,'Earlier');
insert into academy.dashboard_admins values(md5('player0')::uuid);

\ir ../supabase/migrations/202612210005_founder_welcome111.sql

set local role authenticated;
do $$
declare msg jsonb;
begin
  assert not has_table_privilege('authenticated','academy.welcome_messages111','select');
  assert not has_table_privilege('authenticated','academy.welcome_messages111','insert');
  assert not has_function_privilege('anon','public.academy_welcome111(boolean)','execute');
  perform public.test_identity(1);
  assert not public.academy_first_profile('Earlier',400);
  assert public.academy_welcome111() is null;
  perform public.test_identity(15);
  assert not public.academy_first_profile('NotVerified',400);
  assert public.academy_welcome111() is null;
  perform public.test_identity(2);
  assert not public.academy_first_profile('eQQo',400);
  assert public.academy_welcome111() is null;
  assert public.academy_first_profile('OpeningKnight',800);
  assert not public.academy_first_profile('SecondTry',1200);
  msg:=public.academy_welcome111();
  assert msg->>'sender'='Eqqo' and msg->>'unread'='true';
  assert msg->>'body' like 'Hey OpeningKnight, welcome to Grandmaster Academy!%';
  perform public.test_identity(0);
  assert public.academy_welcome111(true) is null;
  perform public.test_identity(3);
  assert public.academy_welcome111(true) is null;
  assert public.academy_first_profile('SecondKnight',400);
  assert public.academy_welcome111()->>'body' like 'Hey SecondKnight,%';
  perform public.test_identity(2);
  assert public.academy_welcome111()=msg;
  assert public.academy_welcome111(true)->>'unread'='false';
  assert public.academy_welcome111()->>'unread'='false';
end $$;
reset role;
do $$
declare founder text:='u:'||md5('player0')::uuid;
  knight text:='u:'||md5('player2')::uuid;
begin
  assert (select count(*) from academy.welcome_messages111)=2;
  assert (select count(*) from academy.connections)=4;
  assert exists(select from academy.connections where src=founder and dst=knight and not blocked);
  assert exists(select from academy.connections where dst=founder and src=knight and not blocked);
  -- With two automatic friends, allow the 100th manual follow, but no more.
  insert into academy.players(id,handle) select 'f:'||i,'Other'||i from generate_series(1,100) i;
  insert into academy.connections(src,dst) select founder,'f:'||i from generate_series(1,99) i;
  assert academy.academy_social(founder,'follow','{}')->>'ok'='true';
  insert into academy.connections(src,dst) values(founder,'f:100');
  begin
    perform academy.academy_social(founder,'follow','{}');
    assert false, 'Manual follows must still be capped at 100';
  exception when raise_exception then assert sqlerrm='Follow limit reached'; end;
  update academy.connections set blocked=true where src=founder and dst=knight;
  assert public.academy_welcome111() is null;
  delete from academy.connections where src=knight and dst=founder;
  assert not public.academy_first_profile('OpeningKnight',800);
  assert not exists(select from academy.connections where src=knight);
  assert not exists(select from academy.welcome_messages111 where recipient=knight);
  delete from academy.players where id='u:'||md5('player3')::uuid;
  assert not exists(select from academy.welcome_messages111);
  delete from academy.dashboard_admins;
  perform public.test_identity(4);
  assert public.academy_first_profile('NoFounder',400);
  assert public.academy_welcome111() is null;
  assert not exists(select from academy.connections where src='u:'||md5('player4')::uuid);
end $$;
rollback;
