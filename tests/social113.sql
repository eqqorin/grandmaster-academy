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
create table academy.player_regions(user_id uuid primary key,code text);
create table academy.profile_cards(player text primary key,photo text,held boolean default false,revision integer default 1);
insert into academy.player_regions values(md5('test112/1')::uuid,'CA');
insert into academy.profile_cards(player,photo,revision) values(public.player112(1),'/9j/2Q==',3);
insert into academy.presence(device,who,seen) values('test',public.player112(1),now());

\ir ../supabase/migrations/202612210007_social113.sql
\ir ../supabase/migrations/202612210008_lobby113.sql
\ir ../supabase/migrations/202612210009_chat113.sql

-- No direct access to private chat tables. Invalid accounts cannot query even
-- simple presence fields via the recipient-scoped API.
do $$
declare rel record;
begin
  assert not has_function_privilege('anon','public.academy_chat113(text,jsonb)','execute');
  assert has_function_privilege('authenticated','public.academy_chat113(text,jsonb)','execute');
  for rel in select c.oid,c.relname,c.relrowsecurity from pg_class c
    where c.relnamespace='academy'::regnamespace and c.relkind='r' and c.relname like '%113%'
  loop
    assert rel.relrowsecurity,rel.relname;
    assert not has_table_privilege('authenticated',rel.oid,'select,insert,delete,update'),rel.relname;
    assert not has_table_privilege('anon',rel.oid,'select,insert,delete,update'),rel.relname;
  end loop;
end $$;
set local role authenticated;
do $$
declare x jsonb; i int;
begin
  foreach i in array array[null,5,6]::integer[] loop
    if i is not null then perform public.as112(i); end if;
    begin
      x:=public.academy_chat113('person','{"handle":"Knight1"}');
      assert x->>'error' is not null,'Rejected identity could read a profile';
    exception when raise_exception or insufficient_privilege then null;
    end;
  end loop;
end $$;

-- Knight1 has a heartbeat, but has not shared presence with anyone.
do $$
declare x jsonb;
begin
  perform public.as112(0);
  x:=public.academy_chat113('person','{"handle":"Knight1"}');
  assert x->>'handle'='Knight1' and x->>'friend'='true' and x->>'avatar'='/9j/2Q==',x;
  assert x->>'status' is null and x->>'game' is null,x;
  assert x->>'region'='CA' and x->>'rating'='800',x;
  assert not(x ?| array['id','email','user_id','seen','player','device']),x;
end $$;
reset role;
insert into academy.friend_visibility(player) values(public.player112(1));
update academy.profile_cards set held=true where player=public.player112(1);
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as112(0);
  x:=public.academy_chat113('person','{"handle":"Knight1"}');
  assert x->>'status'='online' and x->>'avatar' is null,x;
  perform public.as112(2);
  x:=public.academy_chat113('person','{"handle":"Knight1"}');
  assert x->>'status' is null and x->>'game' is null,x;
end $$;
reset role;
update academy.friend_visibility set listed=true where player=public.player112(1);
update academy.presence set away=true;
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as112(2);
  x:=public.academy_chat113('person','{"handle":"Knight1"}');
  assert x->>'status'='away',x;
end $$;
reset role;
update academy.presence set seen=now()-interval '2 minutes',away=false;
update academy.friend_visibility set seen=now()-interval '2 minutes' where player=public.player112(1);
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as112(2);
  x:=public.academy_chat113('person','{"handle":"Knight1"}');
  assert x->>'status' is null and x->>'game' is null,'Stale presence was shown';
end $$;
reset role;
update academy.presence set seen=now();
update academy.friend_visibility set seen=now() where player=public.player112(1);
update academy.games set white_ms=600000,black_ms=600000 where id=md5('game112/4')::uuid;
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as112(0);
  x:=public.academy_chat113('person','{"handle":"Knight1"}');
  assert x->>'status'='playing' and x->>'game'=encode(sha256(convert_to('spectate-v1:'||md5('game112/4')::uuid::text,'UTF8')),'hex'),x;
  assert position(md5('game112/4')::uuid::text in x::text)=0,x;
end $$;
reset role;
update academy.games set stamp=now()-interval '11 minutes' where id=md5('game112/4')::uuid;
set local role authenticated;
do $$
begin
  perform public.as112(0);
  assert public.academy_chat113('person','{"handle":"Knight1"}')->>'game' is null;
end $$;
reset role;
update academy.games set stamp=now(),kind='friend' where id=md5('game112/4')::uuid;
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as112(0);
  x:=public.academy_chat113('person','{"handle":"Knight1"}');
  assert x->>'game' is null,'A private game received a spectator key';
end $$;

-- A receipt needs the recipient to open the thread. Inbox preview alone is
-- insufficient. No unrelated users may react, read, or publish typing status.
do $$
declare
  x jsonb; t jsonb; reaction jsonb;
  line jsonb:=jsonb_build_object('handle','Eqqo','nonce',gen_random_uuid(),
    'kind','text','body','A message only these friends should see');
begin
  perform public.as112(1);
  x:=public.academy_chat113('dm',line);
  assert x#>>'{items,-1,read}'='false',x;
  reaction:=jsonb_build_object('handle','Knight1','id',x#>>'{items,-1,id}','emoji','🔥');
  assert reaction->>'id' is not null;
  perform public.as112(2);
  assert public.academy_chat113('react_dm',reaction)->>'error' is not null;
  assert public.academy_chat113('thread','{"handle":"Knight1"}')->>'error' is not null;
  assert public.academy_chat113('typing','{"handle":"Knight1","active":true}')->>'error' is not null;
  perform public.as112(0);
  x:=public.academy_chat113('unread','{}');
  assert x->>'unread'='1' and x->>'latest'=reaction->>'id',x;
  x:=public.academy_chat113('inbox','{"search":"Knight1"}');
  assert x#>>'{items,0,handle}'='Knight1' and x#>>'{items,0,unread}'='1',x;
  perform public.as112(1);
  x:=public.academy_chat113('thread','{"handle":"Eqqo"}');
  assert x#>>'{items,-1,read}'='false',x;
  perform public.as112(0);
  t:=public.academy_chat113('thread','{"handle":"Knight1"}');
  assert t->>'unread'='0' and t#>>'{items,-1,mine}'='false',t;
  assert public.academy_chat113('react_dm',reaction||'{"emoji":"arbitrary"}'::jsonb)->>'error' is not null;
  x:=public.academy_chat113('react_dm',reaction);
  assert x#>'{items,-1,reactions}' @> '[{"emoji":"🔥","n":1,"mine":true}]'::jsonb,x;
  perform public.as112(1);
  t:=public.academy_chat113('thread','{"handle":"Eqqo"}');
  assert t#>>'{items,-1,read}'='true' and t#>>'{items,-1,reactions,0,mine}'='false',t;
  perform public.as112(0);
  x:=public.academy_chat113('react_dm',reaction||'{"emoji":"😂"}'::jsonb);
  assert jsonb_array_length(x#>'{items,-1,reactions}')=1 and x#>>'{items,-1,reactions,0,emoji}'='😂',x;
  x:=public.academy_chat113('react_dm',reaction||'{"emoji":"😂"}'::jsonb);
  assert jsonb_array_length(x#>'{items,-1,reactions}')=0,x;
  perform public.academy_chat113('typing','{"handle":"Knight1","active":true}');
  perform public.as112(1);
  t:=public.academy_chat113('thread','{"handle":"Eqqo"}');
  assert t->>'typing'='true',t;
  perform public.as112(0);
  perform public.academy_chat113('typing','{"handle":"Knight1","active":false}');
  perform public.as112(1);
  t:=public.academy_chat113('thread','{"handle":"Eqqo"}');
  assert t->>'typing'='false',t;
end $$;

-- A lost connection must not leave a permanent typing indicator.
select public.as112(0);
select public.academy_chat113('typing','{"handle":"Knight1","active":true}');
reset role;
update academy.typing113 set until_at=now()-interval '1 minute' where sender=public.player112(0);
set local role authenticated;
do $$
begin
  perform public.as112(1);
  assert public.academy_chat113('thread','{"handle":"Eqqo"}')->>'typing'='false';
end $$;

-- Attachments carry a position, never arbitrary markup. Language room posts and
-- reactions must not leak into the global feed.
do $$
declare
  fen text:='rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
  card jsonb:=jsonb_build_object('kind','position','ref',fen,'nonce',gen_random_uuid());
  reaction jsonb; x jsonb;
begin
  perform public.as112(0);
  assert public.academy_chat113('dm',card||'{"handle":"Knight1","ref":"<script>"}'::jsonb)->>'error' is not null;
  assert public.academy_chat113('dm',card||'{"handle":"Knight1","ref":"8/8/8/8/8/8/8/8 b - - 0 1"}'::jsonb)->>'error' is not null;
  x:=public.academy_chat113('dm',card||'{"handle":"Knight1"}'::jsonb);
  assert x#>>'{items,-1,kind}'='position' and x#>>'{items,-1,ref}'=fen,x;
  x:=public.academy_chat113('dm',card||'{"handle":"Knight1"}'::jsonb);
  assert (select count(*) from jsonb_array_elements(x->'items') m where m->>'kind'='position')=1,x;
  assert public.academy_chat113('post',card||'{"room":"es","ref":"invalid"}'::jsonb)->>'error' is not null;
  x:=public.academy_chat113('post',card||'{"room":"es"}'::jsonb);
  assert x#>>'{items,0,kind}'='position' and x#>>'{items,0,ref}'=fen,x;
  reaction:=jsonb_build_object('room','es','id',x#>>'{items,0,id}','emoji','👍');
  perform public.as112(1);
  x:=public.academy_chat113('lobby','{"room":"global"}');
  assert jsonb_array_length(x->'items')=0,x;
  assert public.academy_chat113('react_lobby',reaction||'{"room":"global"}'::jsonb)->>'error' is not null;
  x:=public.academy_chat113('react_lobby',reaction);
  assert x#>'{items,0,reactions}' @> '[{"emoji":"👍","n":1,"mine":true}]'::jsonb,x;
  perform public.as112(0);
  x:=public.academy_chat113('lobby','{"room":"es"}');
  assert x#>>'{items,0,reactions,0,mine}'='false',x;
  perform public.as112(1);
  x:=public.academy_chat113('react_lobby',reaction);
  assert jsonb_array_length(x#>'{items,0,reactions}')=0,x;
  x:=public.academy_chat113('thread','{"handle":"Eqqo"}');
  assert x#>>'{items,-1,ref}'=fen,x;
end $$;

-- Muting preserves the friendship and conversation, but silence applies to
-- badges, typing, and lobby posts. The sender receives no notice of the mute.
do $$
declare x jsonb;
begin
  perform public.as112(1);
  x:=public.academy_chat113('mute','{"handle":"Eqqo","muted":true}');
  assert x->>'muted'='true',x;
  x:=public.academy_chat113('muted','{}');
  assert x->'items' @> '[{"handle":"Eqqo"}]'::jsonb,x;
  x:=public.academy_chat113('lobby','{"room":"es"}');
  assert jsonb_array_length(x->'items')=0,x;
  perform public.as112(0);
  perform public.academy_chat113('typing','{"handle":"Knight1","active":true}');
  x:=public.academy_chat113('dm',jsonb_build_object('kind','text','nonce',gen_random_uuid(),
      'handle','Knight1','body','Muted message'));
  assert x->>'error' is null,x;
  perform public.as112(1);
  x:=public.academy_chat113('unread','{}');
  assert x->>'unread'='0',x;
  x:=public.academy_chat113('inbox','{"search":"Eqqo"}');
  assert x#>>'{items,0,unread}'='0' and x#>>'{items,0,muted}'='true',x;
  x:=public.academy_chat113('thread','{"handle":"Eqqo"}');
  assert x->>'muted'='true' and x->>'typing'='false' and x#>>'{items,-1,body}'='Muted message',x;
  x:=public.academy_chat113('mute','{"handle":"Eqqo","muted":false}');
  assert x->>'muted'='false',x;
  x:=public.academy_chat113('lobby','{"room":"es"}');
  assert jsonb_array_length(x->'items')=1,x;
end $$;

-- A block must take immediate precedence over prior visibility and activity.
reset role;
update academy.connections set blocked=true where src=public.player112(0) and dst=public.player112(1);
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as112(1);
  x:=public.academy_chat113('person','{"handle":"Eqqo"}');
  assert x->>'game' is null and x->>'status' is null and x->>'avatar' is null,x;
  assert public.academy_chat113('thread','{"handle":"Eqqo"}')->>'error' is not null;
  assert public.academy_chat113('typing','{"handle":"Eqqo","active":true}')->>'error' is not null;
  x:=public.academy_chat113('lobby','{"room":"es"}');
  assert jsonb_array_length(x->'items')=0,x;
  perform public.as112(0);
  assert public.academy_chat113('thread','{"handle":"Knight1"}')->>'error' is not null;
end $$;
reset role;
rollback;
