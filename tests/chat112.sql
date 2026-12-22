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

-- Authentication and table lockdown. A valid user can call the RPC, never
-- inspect an entire table. An anonymous, banned or unverified user is refused.
do $$
declare
  rel record;
begin
  assert not has_function_privilege('anon','public.academy_chat112(text,jsonb)','execute');
  assert has_function_privilege('authenticated','public.academy_chat112(text,jsonb)','execute');
  for rel in select c.oid,c.relname,c.relrowsecurity from pg_class c
    where c.relnamespace='academy'::regnamespace and c.relkind='r' and c.relname like '%112%'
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
      x:=public.academy_chat112('inbox','{}');
      assert x->>'error' is not null, 'Rejected identity could open the inbox';
    exception when raise_exception or insufficient_privilege then null;
    end;
  end loop;
end $$;

-- Only genuine friends can talk. The account welcome is separate from DM
-- unread counters. A retried send must not increment the recipient counter.
do $$
declare
  x jsonb; message_id uuid;
  test_line jsonb:=jsonb_build_object('handle','Eqqo','nonce',gen_random_uuid(),
    'kind','text','body','Hello from Knight1','ref',null);
begin
  perform public.as112(2);
  assert public.academy_chat112('thread','{"handle":"Eqqo"}')->>'error'='unavailable';
  assert public.academy_chat112('dm',test_line)->>'error'='unavailable';
  perform public.as112(1);
  assert (public.academy_chat112('unread','{}')->>'unread')::int=0;
  x:=public.academy_chat112('inbox','{"search":"Eqqo"}');
  assert x#>>'{items,0,handle}'='Eqqo' and x#>>'{items,0,founder}'='true',x;
  assert jsonb_array_length(public.academy_chat112('inbox','{"search":"zzzzz"}')->'items')=0;
  x:=public.academy_chat112('dm',test_line);
  assert x->>'handle'='Eqqo' and x->>'founder'='true',x;
  assert x#>>'{items,-1,mine}'='true' and x#>>'{items,-1,body}'='Hello from Knight1',x;
  message_id:=(x#>>'{items,-1,id}')::uuid;
  assert message_id is not null;
  x:=public.academy_chat112('dm',test_line);
  assert (select count(*) from jsonb_array_elements(x->'items') m where m->>'body'='Hello from Knight1')=1,x;
  assert (x#>>'{items,-1,id}')::uuid=message_id,x;
  perform public.as112(3);
  assert (public.academy_chat112('unread','{}')->>'unread')::int=0;
  assert public.academy_chat112('report_dm',jsonb_build_object('handle','Knight1','id',message_id))->>'error' is not null;
  perform public.as112(0);
  assert (public.academy_chat112('unread','{}')->>'unread')::int=1;
  x:=public.academy_chat112('inbox','{"search":"Knight1"}');
  assert x#>>'{items,0,handle}'='Knight1' and x#>>'{items,0,unread}'='1',x;
  assert x#>>'{items,0,preview}' like '%Hello from Knight1%',x;
  x:=public.academy_chat112('thread','{"handle":"Knight1"}');
  assert x#>>'{items,-1,mine}'='false' and x#>>'{items,-1,body}'='Hello from Knight1',x;
  assert (public.academy_chat112('unread','{}')->>'unread')::int=0;
  x:=public.academy_chat112('dm',jsonb_build_object('handle','Knight1','nonce',gen_random_uuid(),
    'kind','puzzle','ref','0','body','Try this position'));
  assert x->>'error' is null,x;
  perform public.as112(1);
  x:=public.academy_chat112('thread','{"handle":"Eqqo"}');
  assert exists(select from jsonb_array_elements(x->'items') m where
    m->>'kind'='puzzle' and m->>'ref'='0' and m->>'mine'='false'),x;
  perform public.as112(0);
  x:=public.academy_chat112('report_dm',jsonb_build_object('handle','Knight1','id',message_id));
  assert x->>'error' is null,x;
  x:=public.academy_chat112('thread','{"handle":"Knight1"}');
  assert not exists(select from jsonb_array_elements(x->'items') m where m->>'id'=message_id::text);
end $$;

reset role;
do $$ begin
  assert (select count(*) from academy.tickets where topic='chat' and body like '%Hello from Knight1%')=1;
end $$;
set local role authenticated;

-- Public replay picker, attachment validation, lobby moderation and pin controls.
do $$
declare
  x jsonb; game_id text:=md5('game112/1')::uuid::text; i int;
  sharing jsonb:=jsonb_build_object('kind','game','nonce',gen_random_uuid(),'body','My replay','ref',game_id);
  card_id uuid;
begin
  perform public.as112(1);
  assert public.academy_chat112('pin','{"body":"Spoofed pin"}')->>'error' is not null;
  x:=public.academy_chat112('games','{}');
  assert jsonb_array_length(x->'items')=1 and x#>>'{items,0,id}'=game_id,x;
  for i in 2..6 loop
    x:=public.academy_chat112('game',jsonb_build_object('ref',md5('game112/'||i)::uuid));
    assert x->>'error' is not null, 'Shared a private, unfinished, cancelled or empty game';
  end loop;
  x:=public.academy_chat112('post',sharing||jsonb_build_object('ref',md5('game112/7')::uuid));
  assert x->>'error' is not null,'Shared someone else’s game';
  x:=public.academy_chat112('post',sharing||'{"kind":"puzzle","ref":"-1"}'::jsonb);
  assert x->>'error' is not null,'Accepted invalid puzzle';
  x:=public.academy_chat112('post',sharing);
  assert x#>>'{items,0,kind}'='game' and x#>>'{items,0,ref}'=game_id,x;
  card_id:=(x#>>'{items,0,id}')::uuid;
  assert card_id is not null;
  x:=public.academy_chat112('post',sharing);
  assert jsonb_array_length(x->'items')=1 and (x#>>'{items,0,id}')::uuid=card_id,x;
  perform public.as112(0);
  x:=public.academy_chat112('game',jsonb_build_object('ref',game_id));
  assert x->>'white'='Knight1' and x->>'black'='Knight3' and x#>>'{moves,0}'='e2e4',x;
  assert not(x ?| array['w','b','reserved']),x;
  x:=public.academy_chat112('pin','{"body":"Welcome to the lobby"}');
  assert x#>>'{pin,handle}'='Eqqo' and x#>>'{pin,body}'='Welcome to the lobby',x;
  x:=public.academy_chat112('post',jsonb_build_object('nonce',gen_random_uuid(),
    'kind','puzzle','ref','1','body','Try this puzzle'));
  assert x->>'error' is null,x;
  perform public.as112(1);
  x:=public.academy_chat112('lobby','{}');
  assert x#>>'{pin,handle}'='Eqqo',x;
  assert exists(select from jsonb_array_elements(x->'items') m where m->>'handle'='Eqqo'
    and m->>'founder'='true' and m->>'friend'='true' and m->>'kind'='puzzle' and m->>'ref'='1'),x;
  assert public.academy_chat112('unpin','{}')->>'error' is not null;
  perform public.as112(3);
  x:=public.academy_chat112('report',jsonb_build_object('id',card_id));
  assert x->>'error' is null and not exists(select from jsonb_array_elements(x->'items') m where m->>'id'=card_id::text),x;
  perform public.as112(0);
  x:=public.academy_chat112('lobby','{}');
  assert exists(select from jsonb_array_elements(x->'items') m where m->>'id'=card_id::text),x;
  x:=public.academy_chat112('remove',jsonb_build_object('id',card_id));
  assert x->>'error' is null and not exists(select from jsonb_array_elements(x->'items') m where m->>'id'=card_id::text),x;
  x:=public.academy_chat112('unpin','{}');
  assert x->>'error' is null and x->>'pin' is null,x;
end $$;

-- A challenge must be private, unrated and use the chosen clock for both sides.
do $$
declare x jsonb;
begin
  perform public.as112(7);
  assert public.academy_chat112('challenge','{"handle":"Knight8","seconds":999,"inc":9}')->>'error'='invalid';
  assert public.academy_chat112('challenge','{"handle":"Knight3","seconds":180,"inc":2}')->>'error'='unavailable';
  x:=public.academy_chat112('challenge','{"handle":"Knight8","seconds":180,"inc":2}');
  assert x->>'id' is not null,x;
  assert public.academy_chat112('challenge','{"handle":"Knight8","seconds":300,"inc":0}')->>'error'='active';
end $$;

reset role;
do $$ begin
  assert (select count(*) from academy.games where kind='friend' and w=public.player112(7)
    and reserved=public.player112(8) and b is null and seconds=180 and inc=2 and not rated
    and white_ms=180000 and black_ms=180000)=1;
end $$;

-- Even a blocked pair with two old rows cannot open a conversation.
update academy.connections set blocked=true where src=public.player112(0) and dst=public.player112(1);
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as112(1);
  assert public.academy_chat112('thread','{"handle":"Eqqo"}')->>'error'='unavailable';
  x:=public.academy_chat112('dm',jsonb_build_object('handle','Eqqo','nonce',gen_random_uuid(),'kind','text','body','After block'));
  assert x->>'error'='unavailable',x;
  x:=public.academy_chat112('inbox','{"search":"Eqqo"}');
  assert jsonb_array_length(x->'items')=0,x;
  x:=public.academy_chat112('lobby','{}');
  assert not exists(select from jsonb_array_elements(x->'items') m where m->>'handle'='Eqqo'),x;
  perform public.as112(0);
  assert public.academy_chat112('thread','{"handle":"Knight1"}')->>'error'='unavailable';
end $$;
reset role;
rollback;

