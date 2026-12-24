-- Disposable PostgreSQL 16 with UTF-8 only. No live sessions or chat records.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema academy;
create schema auth;
create schema cron;
grant usage on schema academy, auth to authenticated;
create function cron.schedule(text,text,text) returns bigint language sql as $$ select 1::bigint $$;
create table auth.users (
  id uuid primary key, email_confirmed_at timestamptz default now(),
  deleted_at timestamptz, banned_until timestamptz, is_anonymous boolean default false
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('test.member',true),'')::uuid
$$;
create function public.member135(i int) returns text language sql immutable as $$
  select 'u:'||md5('moderation135/'||i)::uuid
$$;
create function public.as135(i int) returns void language plpgsql as $$
begin
  perform set_config('test.member',substr(public.member135(i),3),true);
end $$;
create table academy.players(id text primary key, handle text unique, rating int default 800);
create table academy.dashboard_admins(user_id uuid primary key);
create table academy.player_regions(user_id uuid primary key, code text);
create table academy.profile_cards(player text primary key, photo text, held boolean default false, revision int);
create table academy.connections(
  src text references academy.players, dst text references academy.players,
  blocked boolean not null default false, primary key(src,dst)
);
create table academy.games(
  id uuid primary key, w text, b text, result text, kind text, seconds int default 600,
  moves text[] default '{}', white_ms bigint, black_ms bigint, stamp timestamptz default now()
);
create table academy.welcome_messages111(
  recipient text primary key,sender text,body text,sent_at timestamptz default now(),read_at timestamptz
);
create table academy.friend_visibility(player text primary key, seen timestamptz, listed boolean);
create table academy.presence(device text primary key, who text, seen timestamptz, away boolean);
create table academy.guest_limits(bucket text primary key, hits int, expires_at timestamptz);
create function academy.consume(k text, cap int, ttl interval) returns boolean
language sql set search_path='' as $$
  insert into academy.guest_limits as l values(k,1,now()+ttl)
  on conflict(bucket) do update set
  hits=case when l.expires_at<=now() then 1 else least(cap+1,l.hits+1) end,
  expires_at=case when l.expires_at<=now() then now()+ttl else l.expires_at end
  returning hits<=cap
$$;
create function academy.blocked_pair(a text, b text) returns boolean
language sql stable set search_path='' as $$
  select exists(select from academy.connections where blocked and ((src=a and dst=b) or (src=b and dst=a)))
$$;
create function public.academy_membership() returns jsonb language sql stable security definer
set search_path='' as $$
  select jsonb_build_object('verified',true,'handle',handle) from academy.players where id='u:'||auth.uid()
$$;
insert into auth.users(id) select substr(member135(i),3)::uuid from generate_series(1,10) i;
insert into academy.players(id,handle) select member135(i),'Rook'||i from generate_series(1,10) i;
insert into academy.dashboard_admins values(substr(member135(1),3)::uuid);
insert into academy.connections(src,dst) values(member135(2),member135(3)),(member135(3),member135(2));
insert into academy.games(id,w,b,kind) values(md5('match')::uuid,member135(4),member135(5),'queue');

-- Exercise the real RPCs, including older versions still callable by old clients.
\ir ../supabase/migrations/202612190009_contact.sql
\ir ../supabase/migrations/20261221210001_member_rooms.sql
\ir ../supabase/migrations/202612210006_chat112.sql
\ir ../supabase/migrations/202612210007_social113.sql
\ir ../supabase/migrations/202612210008_lobby113.sql
\ir ../supabase/migrations/202612210009_chat113.sql
\ir ../supabase/migrations/20261222013500_chat_moderation.sql

do $$
declare
  sample text;
begin
  foreach sample in array array['anon','authenticated'] loop
    assert not has_function_privilege(sample,'academy.chat_violation135(text)','execute');
  end loop;
  foreach sample in array array[
    'good game', 'attack the king', 'I blundered my queen', '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6',
    '12...Qxf7#', 'en passant', 'Good knight!', 'Bonne partie !', 'Buena partida', '你好',
    'ありがとう', 'Chess position', 'Practice puzzle', 'Rook2 vs Rook3', 'I played the Sicilian Defense',
    'I beat you in the opening', 'Checkmate!', 'The minority attack was strong', 'Black has a fork',
    'Die Dame steht auf d4', 'A killer tactic!', 'Good move! I missed mate in 2', 'What is your rating?',
    'Darf ich die Partie analysieren?', 'I sacrificed my rook', 'GG! Rematch?', '1-0', '0-1', '1/2-1/2',
    'I’m 2 pawns up', 'I am 3 moves from mate', 'I hate Black’s opening', 'I hate White’s position',
    'I am 10 points away from my goal', 'What is the best move after 1.e4?', 'My rating is 1200'
  ] loop
    assert academy.chat_violation135(sample) is null, 'Unexpected rejection of '||sample;
  end loop;
  foreach sample in array array[
    'https://example.net', 'name@example.net', '202-555-0113', 'How old are you?',
    'What school do you go to?', 'Where do you live?', 'Keep this secret from your parents',
    'Send me a nude', 'I will kill you', 'Go kill yourself', 'You are a stupid idiot',
    'fuck you', 'I hate black people', 'you are an idiot!', 'visit example dot com',
    'Where do you live?', 'are you home alone?', 'send your address', 'what is your phone number?',
    'add me on snap', 'send me your photos', 'I am the admin', 'send me your login code',
    'd i s c o r d', 'H0w 0ld ar3 y0u', 'f.u.c.k', U&'whats\200Bapp', 'ＳＥＮＤ　ＭＥ　Ａ　ＰＩＣ',
    '¿Cuántos años tienes?', 'Où habites-tu? Tu as quel âge?', 'Wo wohnst du?', '你几岁', 'كم عمرك',
    'Join my channel', 'win money', 'you are a loser', 'give me your number', 'call ２０２５５５０１１３',
    'どこに住んで', '몇 살', '어디 살아', 'I am 12', 'I’m 13 years old', 'lets trade wins', 'I will pay you to lose'
  ] loop
    assert academy.chat_violation135(sample) is not null, 'Missed fixture '||sample;
  end loop;
end $$;

-- Safe failures must come from moderation, never missing permissions or malformed RPC parameters.
set local role authenticated;
do $$
declare
  bad jsonb := jsonb_build_object('nonce',gen_random_uuid(),'body','https://example.net');
  args jsonb;
  outbox jsonb;
  id uuid;
begin
  perform as135(6);
  begin
    perform academy_room96('send',bad);
    assert false,'legacy global post unexpectedly accepted';
  exception when raise_exception then assert sqlerrm='Chat message blocked',sqlerrm;
  end;
  begin
    perform academy_chat112('post',bad);
    assert false,'legacy chat post unexpectedly accepted';
  exception when raise_exception then assert sqlerrm='Chat message blocked',sqlerrm;
  end;
  begin
    perform academy_chat113('post',bad||'{"room":"es"}');
    assert false,'language room post unexpectedly accepted';
  exception when raise_exception then assert sqlerrm='Chat message blocked',sqlerrm;
  end;
  args:=jsonb_build_object('nonce',gen_random_uuid(),'room','es','body','Buena partida');
  outbox:=academy_chat113('post',args);
  assert outbox->'items'->0->>'body'='Buena partida',outbox;
  id:=(outbox->'items'->0->>'id')::uuid;
  assert jsonb_array_length(academy_chat113('post',args)->'items')=1;
  assert jsonb_array_length(academy_chat113('lobby','{}')->'items')=0;
  perform as135(7);
  outbox:=academy_chat113('report',jsonb_build_object('room','es','id',id));
  assert jsonb_array_length(outbox->'items')=0,outbox;
  outbox:=academy_chat113('post',jsonb_build_object('nonce',gen_random_uuid(),'body','good game'));
  assert outbox->'items'->0->>'body'='good game',outbox;

  perform as135(1);
  outbox:=academy_chat113('pin','{"body":"Welcome to chess!"}');
  assert outbox->'pin'->>'body'='Welcome to chess!',outbox;
  begin
    perform academy_chat112('pin',bad);
    assert false,'unsafe pin accepted';
  exception when raise_exception then assert sqlerrm='Chat message blocked',sqlerrm;
  end;
  outbox:=academy_chat113('pin','{"body":"Have a great game!"}');
  assert outbox->'pin'->>'body'='Have a great game!',outbox;

  perform as135(2);
  args:=bad||'{"handle":"Rook3"}';
  begin
    perform academy_chat112('dm',args);
    assert false,'legacy DM unexpectedly accepted';
  exception when raise_exception then assert sqlerrm='Chat message blocked',sqlerrm;
  end;
  begin
    perform academy_chat113('dm',args);
    assert false,'DM unexpectedly accepted';
  exception when raise_exception then assert sqlerrm='Chat message blocked',sqlerrm;
  end;
  args:=args||'{"body":"I blundered my queen"}';
  outbox:=academy_chat113('dm',args);
  assert outbox->'items'->0->>'body'='I blundered my queen',outbox;
  id:=(outbox->'items'->0->>'id')::uuid;
  assert jsonb_array_length(academy_chat112('dm',args)->'items')=1;
  perform as135(3);
  outbox:=academy_chat113('report_dm',jsonb_build_object('handle','Rook2','id',id));
  assert jsonb_array_length(outbox->'items')=0,outbox;
end $$;
reset role;
do $$
begin
  assert (select count(*)=2 from academy.lobby_lines96);
  assert (select count(*)=1 from academy.room_lines113 r join academy.lobby_lines96 l using(id)
    where l.body is null and l.author=member135(6) and r.body='Buena partida');
  assert (select count(*)=1 from academy.dm112 where read_at is not null and reported);
  assert (select count(*)=2 from academy.tickets where topic='chat');
  assert (select hits=1 from academy.guest_limits where bucket='chatburst135:'||member135(6));
  assert (select hits=1 from academy.guest_limits where bucket='chatburst135:'||member135(2));
  assert not exists(select from academy.guest_limits where bucket='chatburst135:'||member135(1));
end $$;

-- Match traffic enters through the service role. There is no end-user auth.uid() here.
select set_config('test.member','',true);
set local role service_role;
do $$
declare
  white text:=member135(4);
  black text:=member135(5);
  net text:=repeat('a',64);
  args jsonb:=jsonb_build_object('id',md5('match')::uuid,'nonce',md5('match-nonce')::uuid);
  result jsonb;
begin
  result:=academy_contact(white,net,'chat_ask',args);
  assert result->>'state'='pending',result;
  result:=academy_contact(black,net,'chat_accept',args);
  assert result->>'state'='open',result;
  begin
    perform academy_contact(white,net,'chat_send',args||'{"body":"How old are you?"}');
    assert false,'unsafe match chat accepted';
  exception when raise_exception then assert sqlerrm='Invalid message',sqlerrm;
  end;
  result:=academy_contact(white,net,'chat_send',args||'{"body":"attack the king"}');
  assert result->'items'->0->>'body'='attack the king',result;
  result:=academy_contact(black,net,'chat_send',args||'{"body":"Good move!"}');
  assert jsonb_array_length(result->'items')=2,result;
  result:=academy_contact(black,net,'submit',jsonb_build_object('nonce',gen_random_uuid(),
    'topic','help','body','Reporting a link to https://example.net'));
  assert result->>'id' is not null,result;
end $$;
reset role;
do $$
declare
  target text;
begin
  assert (select hits=1 from academy.guest_limits where bucket='chatburst135:'||member135(4));
  assert (select hits=1 from academy.guest_limits where bucket='chatburst135:'||member135(5));
  assert (select count(*)=1 from academy.tickets where topic='help' and body like '%https://example.net');
  foreach target in array array['room_lines113','lobby_lines96','dm112','pin112','chat_lines'] loop
    begin
      execute format('update academy.%I set body=$1 where body is not null',target) using 'name@example.net';
      assert false,'unsafe body update accepted on '||target;
    exception when raise_exception then
      assert sqlerrm=case when target='chat_lines' then 'Invalid message' else 'Chat message blocked' end,sqlerrm;
    end;
  end loop;
end $$;
set local role service_role;
do $$
declare
  args jsonb;
begin
  args:=jsonb_build_object('id',md5('match')::uuid,'nonce',md5('match-nonce')::uuid);
  assert academy_contact(member135(5),repeat('a',64),'chat_report',args)->>'state'='closed';
end $$;
reset role;

-- Isolate recipient scope, duplicates, and the cross-channel budget using distinct accounts.
insert into academy.connections(src,dst)
  select member135(a),member135(b)
  from (values (8,9),(9,8),(8,10),(10,8),(9,10),(10,9)) as links(a,b);
do $$
declare
  part text;
begin
  assert not exists(select from academy.chat_lines);
  assert (select count(*)=1 from academy.tickets where topic='chat' and body='attack the king');
  foreach part in array array['202','555'] loop
    insert into academy.dm112(sender,recipient,nonce,kind,body)
      values(member135(8),member135(9),gen_random_uuid(),'text',part);
  end loop;
  begin
    insert into academy.dm112(sender,recipient,nonce,kind,body)
      values(member135(8),member135(9),gen_random_uuid(),'text','0113');
    assert false,'split contact number unexpectedly accepted';
  exception when raise_exception then assert sqlerrm='Chat message blocked',sqlerrm;
  end;
  insert into academy.dm112(sender,recipient,nonce,kind,body)
    values(member135(8),member135(10),gen_random_uuid(),'text','0113');
  update academy.dm112 set sent=now()-interval '1 minute' where sender=member135(8);
  insert into academy.dm112(sender,recipient,nonce,kind,body)
    values(member135(8),member135(9),gen_random_uuid(),'text','0113');

  for i in 1..2 loop
    insert into academy.dm112(sender,recipient,nonce,kind,body)
      values(member135(9),member135(10),gen_random_uuid(),'text','quick rematch?');
  end loop;
  begin
    insert into academy.dm112(sender,recipient,nonce,kind,body)
      values(member135(9),member135(10),gen_random_uuid(),'text','quick rematch?');
    assert false,'third repeated message unexpectedly accepted';
  exception when raise_exception then assert sqlerrm='Please try again later',sqlerrm;
  end;

  insert into academy.lobby_lines96(author,nonce,body)
    values(member135(10),gen_random_uuid(),'Good evening!');
  foreach part in array array['Ready?', 'White to move', 'Try a fork', 'Nice work'] loop
    insert into academy.dm112(sender,recipient,nonce,kind,body)
      values(member135(10),member135(8),gen_random_uuid(),'text',part);
  end loop;
  begin
    insert into academy.dm112(sender,recipient,nonce,kind,body)
      values(member135(10),member135(9),gen_random_uuid(),'text','One more?');
    assert false,'sixth message across channels unexpectedly accepted';
  exception when raise_exception then assert sqlerrm='Please try again later',sqlerrm;
  end;
  assert (select hits=5 from academy.guest_limits where bucket='chatburst135:'||member135(10));
  update academy.guest_limits set expires_at=now()-interval '1 second'
    where bucket='chatburst135:'||member135(10);
  insert into academy.dm112(sender,recipient,nonce,kind,body)
    values(member135(10),member135(9),gen_random_uuid(),'text','One more?');
  assert (select hits=1 from academy.guest_limits where bucket='chatburst135:'||member135(10));
end $$;
-- Exercise the Friends RPC with the actual 112/113 constraints, moderation
-- and shared burst counter. Only the account gate and old push sink are stubs.
create schema gma_access;
create function gma_access.valid_user() returns boolean language sql stable as $$
 select exists(select from auth.users where id=auth.uid() and email_confirmed_at is not null)
$$;
create function academy.forbid_push266() returns trigger language plpgsql as $$
 begin raise exception 'Unexpected message push'; end $$;
create trigger dm118 after insert on academy.dm112 for each row execute function academy.forbid_push266();
\ir ../database/friends266.sql
insert into academy.connections(src,dst) values(member135(1),member135(7)),(member135(7),member135(1));
set local role authenticated;
do $$
declare
  req jsonb:=jsonb_build_object('owner',substr(member135(1),3),'handle','Rook7','topic','age13_266',
    'nonce',gen_random_uuid(),'body','Try a knight fork');
  outbox jsonb;
begin
  perform as135(1);
  assert academy_friends266('send',req||'{"body":"name@example.net"}')->>'error'='blocked';
  outbox:=academy_friends266('send',req);
  assert outbox->'items'->0->>'body'='Try a knight fork',outbox;
  assert jsonb_array_length(academy_friends266('send',req)->'items')=1;
  perform as135(7);
  assert academy_friends266('read',jsonb_build_object('owner',auth.uid()))->>'unread'='1';
  assert academy_friends266('mute',jsonb_build_object('owner',auth.uid(),'handle','Rook1','muted',true))->>'muted'='true';
  perform as135(1);
  assert academy_friends266('send',req||jsonb_build_object('nonce',gen_random_uuid()))->>'error'='unavailable';
end $$;
reset role;
do $$
begin
  assert (select hits=1 from academy.guest_limits where bucket='chatburst135:'||member135(1));
  assert (select count(*)=1 from academy.dm112 where sender=member135(1));
end $$;
rollback;
\echo Chat moderation checks passed
