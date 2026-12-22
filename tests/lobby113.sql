-- Disposable PostgreSQL or PGlite only. No production data, credentials, or messages.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
create schema auth;
create schema academy;
create role anon nologin;
create role authenticated nologin;
grant usage on schema auth,academy to authenticated;
create table auth.users (
  id uuid primary key, email_confirmed_at timestamptz, deleted_at timestamptz,
  is_anonymous boolean default false, banned_until timestamptz
);
create table auth.sessions(id uuid primary key, user_id uuid references auth.users);
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create function public.player112(i int) returns text language sql immutable as $$
  select 'u:'||md5('test112/'||i)::uuid
$$;
create function public.as112(i int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated',
    'sub',md5('test112/'||i)::uuid,'session_id',md5('session112/'||i)::uuid)::text,true);
end $$;

create table academy.players(id text primary key,handle text unique,rating int default 800,created_at timestamptz default now());
create table academy.dashboard_admins(user_id uuid primary key);
create table academy.reserved_handles(owner_id uuid primary key,handle text);
create table academy.connections(
  src text references academy.players on delete cascade,
  dst text references academy.players on delete cascade,
  blocked boolean not null default false, primary key(src,dst), check(src<>dst)
);
create table academy.welcome_messages111(
  recipient text primary key,sender text,body text,sent_at timestamptz default now(),read_at timestamptz,
  foreign key(recipient,sender) references academy.connections(src,dst) on delete cascade,
  foreign key(sender,recipient) references academy.connections(src,dst) on delete cascade
);
create table academy.guest_limits(bucket text primary key,hits integer,expires_at timestamptz);
create table academy.games(
  id uuid primary key default gen_random_uuid(), w text, b text, reserved text, kind text,
  rated boolean default false, seconds int default 600, inc int default 0,
  moves text[] default '{}', white_ms bigint, black_ms bigint, stamp timestamptz default clock_timestamp(),
  result text, reason text, delta int default 0, offer text, version int default 0
);
create table academy.tickets(
  id uuid primary key default gen_random_uuid(), owner_key text, nonce uuid,
  topic text check(topic in ('suggestion','bug','help','chat')),
  body text check(length(body) between 1 and 1000), created timestamptz default now(),
  unique(owner_key,nonce)
);
create table academy.lobby_lines96(
  id uuid primary key default gen_random_uuid(), author text references academy.players on delete cascade,
  nonce uuid, body text check(length(body) between 1 and 280),
  sent timestamptz default statement_timestamp(), unique(author,nonce)
);
create table academy.friend_visibility(player text primary key,seen timestamptz default now(),listed boolean default false);
create table academy.open_challenges(player text primary key);
create table academy.presence(device text primary key, who text, seen timestamptz, away boolean default false);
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
CREATE OR REPLACE FUNCTION academy.blocked_pair(a text, b text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select exists(select from academy.connections where blocked and ((src=a and dst=b) or (src=b and dst=a)))
$function$
;
CREATE OR REPLACE FUNCTION academy.consume(k text, cap integer, ttl interval)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 insert into academy.guest_limits as l values(k,1,now()+ttl)
 on conflict(bucket) do update set
 hits=case when l.expires_at<=now() then 1 else least(cap+1,l.hits+1) end,
 expires_at=case when l.expires_at<=now() then now()+ttl else l.expires_at end
 returning hits<=cap
$function$
;

-- Test doubles limited to the existing public lobby and reserved-invite contracts.
-- The full voice, matchmaking and presence services are outside this test.
create function public.academy_match85(task text,search_id uuid default null,recipient text default null)
returns jsonb language plpgsql as $$
declare
  actor text:='u:'||auth.uid();
  target text;
  match_id uuid;
begin
  assert task='challenge' and search_id is null;
  select p.id into target from academy.players p join academy.friend_visibility v on v.player=p.id
    where p.handle=recipient and p.id<>actor and not academy.blocked_pair(actor,p.id)
      and exists(select from academy.connections where src=actor and dst=p.id)
      and exists(select from academy.connections where src=p.id and dst=actor);
  if target is null then return '{"error":"unavailable"}';end if;
  insert into academy.games(w,reserved,kind,white_ms,black_ms)
    values(actor,target,'friend',600000,600000) returning id into match_id;
  return jsonb_build_object('id',match_id);
end $$;

create function academy.room96(task text,payload jsonb)
returns jsonb language plpgsql as $$
declare
  actor text:='u:'||auth.uid();
  admin boolean:=exists(select from academy.dashboard_admins where user_id=auth.uid());
  report_key text:=encode(sha256(convert_to('support-v1:'||actor,'UTF8')),'hex');
  target uuid:=(payload->>'id')::uuid;
  items jsonb;
begin
  if task='send' then
    insert into academy.lobby_lines96(author,nonce,body)
      values(actor,(payload->>'nonce')::uuid,payload->>'body') on conflict(author,nonce) do nothing;
  elsif task='remove' then
    update academy.lobby_lines96 set body=null where id=target and (author=actor or admin);
    if not found then raise exception 'Unavailable';end if;
  elsif task='report' then
    insert into academy.tickets(owner_key,nonce,topic,body)
      select report_key,id,'chat',body from academy.lobby_lines96 where id=target and author<>actor
      on conflict(owner_key,nonce) do nothing;
  else assert task='lobby';end if;
  select coalesce(jsonb_agg(to_jsonb(t) order by t.sent,t.id),'[]') into items from (
    select l.id,p.handle,l.author=actor as mine,l.body,l.sent from academy.lobby_lines96 l
    join academy.players p on p.id=l.author where l.sent>now()-interval '24 hours' and l.body is not null
      and not academy.blocked_pair(actor,l.author)
      and not exists(select from academy.tickets r where r.owner_key=report_key and r.nonce=l.id and r.topic='chat')
    order by l.sent desc,l.id desc limit 40
  ) t;
  return jsonb_build_object('admin',admin,'items',items,'slot',1);
end $$;
create function public.academy_room96(task text,payload jsonb) returns jsonb
language sql as $$ select academy.room96(task,payload) $$;

-- 0 founder, 1 friend, 2 unilateral follower, 3 and 4 unrelated players,
-- 5 banned, 6 unverified, 7 and 8 a separate challenge pair.
insert into auth.users(id,email_confirmed_at,banned_until)
  select md5('test112/'||i)::uuid,case when i<>6 then now() end,
         case when i=5 then now()+interval '1 day' end from generate_series(0,8) i;
insert into auth.sessions select md5('session112/'||i)::uuid,md5('test112/'||i)::uuid from generate_series(0,8) i;
insert into academy.players(id,handle) select public.player112(i),case when i=0 then 'Eqqo' else 'Knight'||i end
  from generate_series(0,8) i;
insert into academy.dashboard_admins values (md5('test112/0')::uuid);
insert into academy.connections(src,dst) select public.player112(a),public.player112(b)
  from (values(0,1),(1,0),(2,0),(7,8),(8,7)) x(a,b);
insert into academy.welcome_messages111(recipient,sender,body)
  values(public.player112(1),public.player112(0),'Welcome, Knight1!');
insert into academy.friend_visibility(player) values(public.player112(8));
insert into academy.games(id,w,b,kind,result,moves)
  select md5('game112/'||i)::uuid,public.player112(a),public.player112(b),kind,result,
    case when i=6 then '{}'::text[] else array['e2e4','e7e5'] end
  from (values (1,1,3,'queue','1-0'),(2,1,3,'friend','1-0'),(3,1,3,'rematch','0-1'),
    (4,1,3,'queue',null),(5,1,3,'queue','cancelled'),(6,1,3,'queue','0-1'),
    (7,3,4,'queue','1/2-1/2')) as rows(i,a,b,kind,result);

\ir ../supabase/migrations/202612210006_chat112.sql

-- Insert existing history first. No language assignment or rewrite is needed.
insert into academy.lobby_lines96(author,nonce,body,sent)
 values(public.player112(0),gen_random_uuid(),'Global original',now()-interval '2 minutes'),
       (public.player112(1),gen_random_uuid(),'Expired global',now()-interval '25 hours');

\ir ../supabase/migrations/202612210007_social113.sql
\ir ../supabase/migrations/202612210008_lobby113.sql

do $$
declare
  start_fen text:='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  invalid text; nonce1 uuid:=gen_random_uuid(); private_room_id uuid; pos_id uuid;
  x jsonb; req jsonb; language_code text;
begin
  assert not has_function_privilege('authenticated','academy.lobby113(text,jsonb)','execute');
  assert not has_function_privilege('anon','academy.lobby113(text,jsonb)','execute');
  assert not has_table_privilege('authenticated','academy.room_lines113','select,insert,update,delete');
  assert not has_table_privilege('anon','academy.room_lines113','select,insert,update,delete');
  assert (select relrowsecurity from pg_class where oid='academy.room_lines113'::regclass);
  assert academy.position113(start_fen);
  assert academy.position113('7k/8/8/8/8/8/8/K7 b - - 0 9');
  foreach invalid in array array[null,'','<script>','8/8/8/8/8/8/8/8 w - - 0 1',
    'k7/8/8/8/8/8/8/KK6 w - - 0 1','7k/8/8/8/8/8/8/K7 w - a3 0 1',
    '7k/8/8/8/8/8/8/KP6 w - - 0 1','7k/8/8/8/8/8/8/K44 w - - 0 1',
    '7k/8/8/8/8/8/8/K5 w - - 0 1'] loop
    assert not academy.position113(invalid),coalesce(invalid,'null');
  end loop;
  perform public.as112(1);
  x:=academy.lobby113('lobby','{}');
  assert x->>'room'='global' and jsonb_array_length(x->'items')=1,x;
  assert x#>>'{items,0,body}'='Global original' and x#>>'{items,0,founder}'='true' and x#>>'{items,0,friend}'='true',x;
  foreach language_code in array array['en','ar','bn','de','es','fa','fil','fr','he','hi','id','it',
    'ja','ko','nb','nl','pl','pt-BR','ru','sv','tr','uk','vi','zh-Hans','zh-Hant'] loop
    x:=academy.lobby113('lobby',jsonb_build_object('room',language_code));
    assert x->>'room'=language_code and x->'items'='[]',x;
  end loop;
  assert academy.lobby113('lobby','{"room":"all"}')->>'error'='invalid';
  assert academy.lobby113('pin','{"room":"es","body":"Spoofed announcement"}')->>'error'='unavailable';
  req:=jsonb_build_object('nonce',nonce1,'room','es','kind','text','body','¡Hola!');
  assert academy.lobby113('post',req||'{"kind":"position","ref":"fake"}')->>'error'='invalid';
  x:=academy.lobby113('post',req);
  assert x#>>'{items,0,body}'='¡Hola!' and x#>>'{items,0,mine}'='true',x;
  private_room_id:=(x#>>'{items,0,id}')::uuid;
  x:=academy.lobby113('post',req);
  assert jsonb_array_length(x->'items')=1 and (x#>>'{items,0,id}')::uuid=private_room_id,x;
  x:=academy.lobby113('post',req||'{"room":"global"}');
  assert jsonb_array_length(x->'items')=1 and x#>>'{items,0,body}'='Global original',x;
  assert (select body is null from academy.lobby_lines96 where id=private_room_id);
  assert not (public.academy_room96('lobby','{}')::text like '%¡Hola!%');
  assert not (public.academy_chat112('lobby','{}')::text like '%¡Hola!%');
  assert academy.lobby113('lobby','{"room":"en"}')->'items'='[]';
  assert academy.lobby113('remove',jsonb_build_object('id',private_room_id))->>'error'='unavailable';

  perform public.as112(0);
  x:=academy.lobby113('pin','{"room":"global","body":"Weekend chess"}');
  assert x#>>'{pin,body}'='Weekend chess',x;
  x:=academy.lobby113('lobby','{"room":"es"}');
  assert x#>>'{pin,body}'='Weekend chess' and x#>>'{pin,founder}'='true',x;
  assert x#>>'{items,0,friend}'='true' and x#>>'{items,0,founder}'='false',x;
  x:=academy.lobby113('post',jsonb_build_object('room','fr','nonce',gen_random_uuid(),
      'kind','position','ref',start_fen));
  assert x#>>'{items,0,ref}'=start_fen and x#>>'{items,0,kind}'='position',x;
  pos_id:=(x#>>'{items,0,id}')::uuid;
  insert into academy.reactions113(actor_id,post,emoji) values(public.player112(1),pos_id,'👍');
  assert (select count(*) from academy.reactions113 where post=pos_id)=1;
  assert not (public.academy_chat112('lobby','{}')::text like '%rnbqkbnr%');

  perform public.as112(2);
  x:=academy.lobby113('post',jsonb_build_object('room','global','nonce',gen_random_uuid(),
      'kind','position','ref',start_fen));
  assert x#>>'{items,-1,ref}'=start_fen and x#>>'{items,-1,kind}'='position',x;
  x:=academy.lobby113('remove',jsonb_build_object('room','es','id',private_room_id));
  assert x->>'error'='unavailable',x;
  x:=academy.lobby113('report',jsonb_build_object('room','es','id',private_room_id));
  assert x->'items'='[]',x;
  assert exists(select from academy.tickets where topic='chat' and body like '%¡Hola!%');
  perform public.as112(3);
  assert academy.lobby113('lobby','{"room":"es"}')#>>'{items,0,body}'='¡Hola!';
  insert into academy.mutes113(owner_id,peer) values(public.player112(3),public.player112(0));
  x:=academy.lobby113('lobby','{"room":"fr"}');
  assert x->'items'='[]' and x->>'pin' is null,x;
  assert jsonb_array_length(academy.lobby113('lobby','{}')->'items')=1;
  insert into academy.connections(src,dst,blocked) values(public.player112(1),public.player112(3),true);
  assert academy.lobby113('lobby','{"room":"es"}')->'items'='[]';
  perform public.as112(0);
  x:=academy.lobby113('remove',jsonb_build_object('room','es','id',private_room_id));
  assert x->'items'='[]',x;
  x:=academy.lobby113('unpin','{"room":"es"}');
  assert x->>'pin' is null,x;
  perform public.as112(1);
  x:=academy.lobby113('post',req);
  assert x->'items'='[]',x;
  assert (select count(*) from academy.lobby_lines96 where id=private_room_id)=1;
  delete from academy.lobby_lines96 where id=pos_id;
  assert not exists(select from academy.room_lines113 where id=pos_id);
  assert not exists(select from academy.lobby_shares112 where id=pos_id);
  assert not exists(select from academy.reactions113 where post=pos_id);
end $$;
rollback;

