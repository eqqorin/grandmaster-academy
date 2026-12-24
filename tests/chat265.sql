-- Run after progress263.sql in the existing learning244 rollback fixture.
-- Exercise the repository's real chat writer and moderation triggers. Only
-- stub unrelated provider endpoints, rate counters and routing dependencies.
savepoint check_chat265;
create unique index chat_game_fixture265 on academy.games(id);
create table academy.mutes113(owner_id text,peer text,primary key(owner_id,peer));
create table academy.block_fixture265(a text,b text);
create function academy.blocked_pair(a text,b text) returns boolean language sql as $$
 select exists(select from academy.block_fixture265 t where (t.a,t.b) in (($1,$2),($2,$1)))
$$;
create function academy.consume(text,integer,interval) returns boolean language sql as $$select true$$;
\ir ../supabase/migrations/202612190009_contact.sql
alter function public.academy_contact(text,text,text,jsonb) set schema academy;
-- Match every field used by chat_recent135 and screen_chat135, even for
-- the retired sources. The shared trigger is installed on all five tables.
create table academy.lobby_lines96(
 id uuid primary key default gen_random_uuid(),author text not null,
 body text,sent timestamptz not null default now());
create table academy.room_lines113(
 id uuid primary key references academy.lobby_lines96(id),room text not null,body text);
create table academy.pin112(author text,body text);
create table academy.dm112(
 id uuid primary key default gen_random_uuid(),sender text not null,recipient text not null,
 kind text not null default 'text',body text,sent timestamptz not null default now(),reported boolean not null default false);
create table academy.duels113(id uuid primary key references academy.dm112(id),fen text,line text[]);
create table academy.connections(src text,dst text,blocked boolean default false,primary key(src,dst));
insert into academy.connections(src,dst)
 select 'u:'||md5(a::text)::uuid,'u:'||md5(b::text)::uuid from (values(1,2),(2,1),(1,3)) f(a,b);
insert into academy.dm112(id,sender,recipient,kind,body,reported,sent)
 select md5('invite'||n)::uuid,'u:'||md5(a::text)::uuid,'u:'||md5(b::text)::uuid,
  kind,'Private message',reported,now()+n*interval '1 second'
 from (values(1,1,2,'duel',false),(2,2,1,'duel',false),(3,1,2,'text',false),
  (4,1,2,'duel',true),(5,1,2,'duel',false),(6,3,1,'duel',false)) f(n,a,b,kind,reported);
insert into academy.duels113(id,fen,line) select id,'hidden position',array['hidden solution']
 from academy.dm112 where id<>md5('invite5')::uuid;
\ir ../supabase/migrations/20261222013500_chat_moderation.sql
create function public.academy_id_begin131(uuid,text) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.academy_id_bind131(uuid,uuid,uuid) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.academy_id_finish131(uuid,uuid,uuid,text) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.academy_id_get131(uuid) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.academy_id_status131() returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.academy_id_badges131(text[]) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.academy_room96(text,jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
create function academy.room96(text,jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
create function academy.lobby113(text,jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
create function academy.chat112(text,jsonb) returns jsonb language sql as $$select jsonb_build_object('called',$1)$$;
create function academy.chat113(text,jsonb) returns jsonb language sql as $$select jsonb_build_object('called',$1)$$;
\ir ../database/chat265.sql

do $$
declare sig text;
begin
 foreach sig in array array['public.academy_id_begin131(uuid,text)','public.academy_id_bind131(uuid,uuid,uuid)',
 'public.academy_id_finish131(uuid,uuid,uuid,text)','public.academy_id_get131(uuid)',
 'public.academy_id_status131()','public.academy_id_badges131(text[])','public.academy_room96(text,jsonb)',
 'academy.room96(text,jsonb)','academy.chat112(text,jsonb)','academy.chat113(text,jsonb)','academy.lobby113(text,jsonb)',
 'academy.academy_contact(text,text,text,jsonb)'] loop
  assert not has_function_privilege('authenticated',sig,'execute'),sig;
  assert not has_function_privilege('anon',sig,'execute'),sig;
  assert not has_function_privilege('service_role',sig,'execute'),sig;
 end loop;
 assert not has_function_privilege('anon','public.academy_contact(text,text,text,jsonb)','execute');
 assert not has_function_privilege('authenticated','public.academy_contact(text,text,text,jsonb)','execute');
 assert has_function_privilege('service_role','public.academy_contact(text,text,text,jsonb)','execute');
end $$;
set local role authenticated;
do $$
declare op text;
begin
 perform public.login244(1,'aal1');
 foreach op in array array['lobby','pin','unpin','post','dm','inbox','unread','thread','typing','react_lobby','react_dm'] loop
  assert public.academy_chat112(op)->>'error'='unavailable',op;
  assert public.academy_chat113(op)->>'error'='unavailable',op;
 end loop;
 assert public.academy_chat113('lobby','{"room":"global"}')->'items'='[]'::jsonb;
 assert public.academy_chat113('post','{"room":"global","body":"No delivery"}')->>'error'='unavailable';
 assert public.academy_chat113('post','{"room":"en","body":"No delivery"}')->>'error'='unavailable';
 assert public.academy_chat112('post','{"body":"No delivery"}')->>'error'='unavailable';
 foreach op in array array['challenge','games','game'] loop
  assert public.academy_chat112(op)->>'called'=op,op;
  assert public.academy_chat113(op)->>'called'=op,op;
 end loop;
 foreach op in array array['person','mute','muted'] loop
  assert public.academy_chat113(op)->>'called'=op,op;
 end loop;
 assert public.academy_chat113('duels','{"handle":"User3"}')=jsonb_build_object('items',jsonb_build_array(
  jsonb_build_object('id',md5('invite2')::uuid,'handle','User2','mine',false),
  jsonb_build_object('id',md5('invite1')::uuid,'handle','User2','mine',true)));
 perform public.login244(3,'aal1');
 assert public.academy_chat113('duels')='{"items":[]}'::jsonb;
 perform public.login244(4,'aal1');
 assert public.academy_chat113('duels','{"handle":"User1"}')='{"items":[]}'::jsonb;
end $$;
reset role;

select public.login244(1,'aal1');
update academy.connections set blocked=true where src='u:'||md5('2')::uuid;
do $$ begin assert public.academy_chat113('duels')='{"items":[]}'::jsonb;end $$;
update academy.connections set blocked=false;
insert into academy.dm112(sender,recipient,kind,sent)
 select 'u:'||md5('1')::uuid,'u:'||md5('2')::uuid,'duel',now()-i*interval '1 second' from generate_series(1,22) i;
insert into academy.duels113(id) select id from academy.dm112 where body is null;
do $$ begin assert jsonb_array_length(public.academy_chat113('duels')->'items')=20;end $$;

insert into academy.games(id,w,b,stamp) values
 (md5('match265')::uuid,'u:'||md5('1')::uuid,'u:'||md5('2')::uuid,now()),
 (md5('guest265')::uuid,'u:'||md5('1')::uuid,'g:'||repeat('1',64),now());
create function public.contact_fixture265(who integer,action text,extra jsonb default '{}')
returns jsonb language sql as $$
 select public.academy_contact('u:'||md5(who::text)::uuid,repeat('a',64),'chat_'||action,
  jsonb_build_object('id',md5('match265')::uuid,'nonce',md5('msg265')::uuid,'topic','age13_265')||extra)
$$;
set local role service_role;
do $$
declare r jsonb;
begin
 assert public.contact_fixture265(3,'read')->>'state'='closed';
 assert public.contact_fixture265(1,'ask',jsonb_build_object('id',md5('guest265')::uuid))->>'state'='closed';
 assert public.contact_fixture265(1,'ask','{"topic":null}')->>'state'='closed';
 assert public.contact_fixture265(1,'ask')->>'state'='pending';
 assert public.contact_fixture265(2,'accept','{"topic":"other"}')->>'state'='closed';
 begin perform public.contact_fixture265(1,'send','{"body":"Hello"}');assert false;
 exception when raise_exception then assert sqlerrm='Chat unavailable';end;
 assert public.contact_fixture265(2,'accept')->>'state'='open';
 assert public.contact_fixture265(1,'send','{"body":"Hello","topic":null}')->>'state'='closed';
 begin perform public.contact_fixture265(1,'send','{"body":"name@example.org"}');assert false;
 exception when raise_exception then assert sqlerrm='Invalid message';end;
 begin perform public.contact_fixture265(1,'send',jsonb_build_object('body',repeat('x',281)));assert false;
 exception when raise_exception then assert sqlerrm='Invalid message';end;
 perform public.contact_fixture265(1,'send','{"body":"Good game"}');
 perform public.contact_fixture265(1,'send','{"body":"Good game"}');
 r:=public.contact_fixture265(2,'read');
 assert jsonb_array_length(r->'items')=1 and r#>>'{items,0,body}'='Good game';
 assert public.academy_contact('u:'||md5('1')::uuid,repeat('a',64),'submit',
    jsonb_build_object('topic','help','nonce',gen_random_uuid(),'body','Help with profile')) ? 'id';
end $$;
reset role;
insert into academy.mutes113 values('u:'||md5('1')::uuid,'u:'||md5('2')::uuid);
do $$ begin
 assert public.academy_chat113('duels')='{"items":[]}'::jsonb;
 assert public.contact_fixture265(1,'read') @> '{"state":"closed","muted":true,"items":[]}';
 assert public.contact_fixture265(2,'send','{"body":"Hello"}')->>'state'='closed';
end $$;
delete from academy.mutes113;
insert into academy.block_fixture265 values('u:'||md5('1')::uuid,'u:'||md5('2')::uuid);
do $$ begin assert public.contact_fixture265(2,'read')->>'state'='closed';end $$;
delete from academy.block_fixture265;
update auth.users set banned_until=now()+interval '1 hour' where id=md5('2')::uuid;
do $$ begin
 assert public.contact_fixture265(1,'read')->>'state'='closed';
 assert public.academy_chat113('duels')='{"items":[]}'::jsonb;
end $$;
update auth.users set banned_until=null where id=md5('2')::uuid;
update academy.games set result='1-0' where id=md5('match265')::uuid;
do $$ begin
 assert public.contact_fixture265(2,'read')->>'state'='ended';
 begin perform public.contact_fixture265(1,'send','{"body":"Hello"}');assert false;
 exception when raise_exception then assert sqlerrm='Chat unavailable';end;
 assert public.contact_fixture265(2,'report','{"body":"ignored"}')->>'state'='closed';
 assert exists(select from academy.tickets where game=md5('match265')::uuid and body='Good game' and topic='chat');
end $$;
rollback to savepoint check_chat265;
release savepoint check_chat265;
