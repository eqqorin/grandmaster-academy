-- Ephemeral DB only. Run after chat265.sql in learning244.sql.
savepoint check_friends266;
create table academy.connections(
 src text,dst text,blocked boolean not null default false,
 primary key(src,dst),check(src<>dst));
create table academy.mutes113(owner_id text,peer text,primary key(owner_id,peer));
create table academy.dm112(
 id uuid primary key default gen_random_uuid(),sender text not null,recipient text not null,
 nonce uuid not null,body text not null check(length(body) between 1 and 500),
 kind text not null,ref text,sent timestamptz not null default clock_timestamp(),
 read_at timestamptz,reported boolean not null default false,
 unique(sender,nonce),check(sender<>recipient),
 foreign key(sender,recipient) references academy.connections(src,dst) on delete cascade,
 foreign key(recipient,sender) references academy.connections(src,dst) on delete cascade);
create function academy.consume(text,integer,interval) returns boolean language sql as $$
 select coalesce(current_setting('test.throttle266',true),'')<>split_part($1,':',1)
$$;
create function academy.test_push266() returns trigger language plpgsql as $$
begin raise exception 'Unexpected legacy notification';end $$;
create trigger dm118 after insert on academy.dm112 for each row
 when(not new.reported and new.read_at is null) execute function academy.test_push266();
create unique index friend_game_fixture266 on academy.games(id);
\ir ../supabase/migrations/202612190009_contact.sql
create table academy.lobby_lines96(id uuid,author text,body text,sent timestamptz);
create table academy.room_lines113(id uuid,room text,body text);
create table academy.pin112(body text);
\ir ../supabase/migrations/20261222013500_chat_moderation.sql
\ir ../database/friends266.sql

insert into academy.connections(src,dst)
 select 'u:'||md5(a::text)::uuid,'u:'||md5(b::text)::uuid
 from (values(1,2),(2,1),(1,3),(1,4),(4,1)) f(a,b);
-- An existing text and an old puzzle invitation are distinguished by kind.
insert into academy.dm112(sender,recipient,nonce,body,kind,sent)
 select 'u:'||md5('1')::uuid,'u:'||md5('2')::uuid,gen_random_uuid(),entry,format,now()-interval '2 days'
 from (values('Good luck','text'),('Chess position','position'),('Puzzle duel','duel')) f(entry,format);

create function public.f266(n integer,cmd text,extra jsonb default '{}')
returns jsonb language sql as $$
 select public.academy_friends266(cmd,jsonb_build_object('owner',md5(n::text)::uuid)||extra)
$$;

set local role authenticated;
do $$
declare a jsonb:='{"handle":"user2"}';b jsonb:='{"handle":"User1"}';
 msg jsonb:=a||jsonb_build_object('topic','age13_266','body','Nice fork','nonce',gen_random_uuid());
 list jsonb; thread jsonb; wanted text;
begin
 perform public.login244(1,'aal1');
 assert not has_function_privilege('anon','public.academy_friends266(text,jsonb)','execute');
 assert not has_function_privilege('service_role','public.academy_friends266(text,jsonb)','execute');
 assert has_function_privilege('authenticated','public.academy_friends266(text,jsonb)','execute');
 begin perform public.f266(2,'read');assert false,'Forged owner accepted';
 exception when insufficient_privilege then null;end;
 assert public.f266(1,'lobby')->>'error'='invalid';
 assert public.f266(1,'post',msg)->>'error'='invalid';
 assert public.f266(1,'thread',b)->>'error'='unavailable';
 assert public.f266(1,'thread','{"handle":"User3"}')->>'error'='unavailable';
 assert public.f266(1,'send',msg||'{"handle":"User3"}')->>'error'='unavailable';
 assert public.f266(1,'send',msg-'topic')->>'error'='invalid';
 assert public.f266(1,'send',msg||'{"kind":"duel"}')->>'error'='invalid';
 assert public.f266(1,'send',msg||'{"nonce":"bad"}')->>'error'='invalid';
 assert public.f266(1,'send',msg||'{"body":"  "}')->>'error'='invalid';
 assert public.f266(1,'send',msg||jsonb_build_object('body',repeat('a',281)))->>'error'='invalid';
 assert public.f266(1,'send',msg||'{"body":"name@example.org"}')->>'error'='blocked';
 perform set_config('test.throttle266','dm112',true);
 assert public.f266(1,'send',msg)->>'error'='slow';
 perform set_config('test.throttle266','chatburst135',true);
 assert public.f266(1,'send',msg)->>'error'='slow';
 perform set_config('test.throttle266','',true);
 thread:=public.f266(1,'send',msg);
 assert thread->>'handle'='User2' and jsonb_array_length(thread->'items')=2;
 assert thread#>>'{items,0,body}'='Good luck' and thread#>>'{items,1,body}'='Nice fork';
 assert thread#>'{items,1,mine}'='true'::jsonb and thread#>>'{items,1,sent}' like '%T%';
 assert ((thread#>'{items,1}')-array['body','id','sent','mine'])='{}'::jsonb;
 wanted:=thread#>>'{items,1,id}';
 assert public.f266(1,'send',msg)=thread;
 assert public.f266(1,'send',msg||'{"handle":"User4"}')->>'error'='invalid';
 assert public.f266(1,'send',msg||'{"body":"Changed"}')->>'error'='invalid';
 assert public.f266(1,'report',a||jsonb_build_object('id',wanted))->>'error'='unavailable';
 perform public.login244(3,'aal1');
 assert public.f266(3,'read')='{"items":[],"unread":0}'::jsonb;
 assert public.f266(3,'thread',b)->>'error'='unavailable';
 perform public.login244(4,'aal1');
 assert public.f266(4,'report',b||jsonb_build_object('id',wanted))->>'error'='unavailable';
 perform public.login244(2,'aal1');
 list:=public.f266(2,'read');
 assert list='{"items":[{"handle":"User1","muted":false,"unread":2}],"unread":2}'::jsonb;
 assert public.f266(2,'thread',b)#>'{items,1,mine}'='false'::jsonb;
 assert public.f266(2,'read')->>'unread'='0';
 assert public.f266(2,'mute',b||'{"muted":true}')='{"muted":true}'::jsonb;
 assert public.f266(2,'read')#>>'{items,0,muted}'='true';
 assert public.f266(2,'thread',b)->>'error'='unavailable';
 perform public.login244(1,'aal1');
 assert public.f266(1,'thread',a)->>'error'='unavailable';
 assert public.f266(1,'send',msg)->>'error'='unavailable';
 assert public.f266(1,'read')::text not like '%User2%';
 perform public.login244(2,'aal1');
 assert public.f266(2,'mute',b||'{"muted":false}')='{"muted":false}'::jsonb;
 assert public.f266(2,'thread',b)#>>'{items,1,id}'=wanted;
 perform set_config('test.throttle266','report112',true);
 assert public.f266(2,'report',b||jsonb_build_object('id',wanted))->>'error'='slow';
 perform set_config('test.throttle266','',true);
 thread:=public.f266(2,'report',b||jsonb_build_object('id',wanted,'body','Do not trust the client'));
 assert jsonb_array_length(thread->'items')=1;
 assert public.f266(2,'report',b||jsonb_build_object('id',wanted))=thread;
end $$;
reset role;
do $$ begin
 assert (select count(*) from academy.tickets where topic='chat')=1;
 assert exists(select from academy.tickets where body like '%Nice fork%' and body not like '%Do not trust%');
 assert (select count(*) from academy.dm112 where kind='text')=2;
 assert (select count(*) from academy.dm112 where kind<>'text' and read_at is null)=2;
end $$;
select public.login244(1,'aal1');
update auth.users set is_anonymous=true where id=md5('2')::uuid;
do $$ begin assert public.f266(1,'thread','{"handle":"User2"}')->>'error'='unavailable';end $$;
update auth.users set is_anonymous=false,banned_until=now()+interval '1 day' where id=md5('2')::uuid;
do $$ begin assert public.f266(1,'thread','{"handle":"User2"}')->>'error'='unavailable';end $$;
update auth.users set banned_until=null where id=md5('2')::uuid;
update academy.connections set blocked=true where src='u:'||md5('2')::uuid;
do $$ begin assert public.f266(1,'thread','{"handle":"User2"}')->>'error'='unavailable';end $$;
delete from academy.connections where src='u:'||md5('2')::uuid;
do $$ begin
 assert public.f266(1,'thread','{"handle":"User2"}')->>'error'='unavailable';
 assert not exists(select from academy.dm112);
 assert exists(select from academy.tickets where topic='chat');
end $$;
delete from auth.sessions where user_id=md5('1')::uuid;
do $$ begin
 begin perform public.f266(1,'read');assert false,'Expired session accepted';
 exception when insufficient_privilege then null;end;
end $$;
rollback to savepoint check_friends266;
release savepoint check_friends266;
