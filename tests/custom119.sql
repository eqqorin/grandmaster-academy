-- Disposable Postgres / PGlite. No normal game or player rating tables.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts=on;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema academy;
create schema academy_push;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean default false,deleted_at timestamptz,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create function auth.jwt() returns jsonb language sql as $$
 select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql as $$select (auth.jwt()->>'sub')::uuid$$;
create function public.actor119(n int) returns text language sql as $$ select 'u:'||md5('player'||n)::uuid $$;
create function public.as119(n int,s int default null) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub',md5('player'||n)::uuid,
   'session_id',md5('session'||coalesce(s,n))::uuid)::text,true)
$$;
create table academy.players(id text primary key,handle text);
create table academy.connections(src text,dst text,blocked boolean not null default false,primary key(src,dst));
create table academy_push.queue(kind text,target text,actor text,ref text,dedupe text,ttl int);
create function academy_push.emit(text,text,text,text,text,int) returns void language plpgsql as $$
begin
 if current_setting('fixture.badpush',true)='yes' then raise exception 'offline';end if;
 insert into academy_push.queue values($1,$2,$3,$4,$5,$6);
end $$;
create function academy_push.current118(kind text,player text,actor text,ref text,dedupe text)
 returns boolean language sql as $$select $1='legacy'$$;
create function academy.consume(text,int,interval) returns boolean language sql as $$
 select coalesce(current_setting('fixture.busy',true),'')<>'yes'
$$;
insert into auth.users(id,email_confirmed_at) select md5('player'||i)::uuid,now() from generate_series(1,12)i;
insert into auth.sessions select md5('session'||i)::uuid,md5('player'||i)::uuid,null from generate_series(1,12)i;
insert into academy.players select public.actor119(i),'User'||i from generate_series(1,12)i;
insert into academy.connections(src,dst) select public.actor119(1),public.actor119(i) from generate_series(2,12)i;
insert into academy.connections(src,dst) select public.actor119(i),public.actor119(1) from generate_series(2,11)i;
update academy.connections set blocked=true where src=public.actor119(10);
update auth.users set deleted_at=now() where id=md5('player9')::uuid;
update auth.users set banned_until=now()+interval '2 days' where id=md5('player8')::uuid;
update auth.users set email_confirmed_at=null where id=md5('player7')::uuid;
update auth.users set is_anonymous=true where id=md5('player6')::uuid;
update auth.sessions set not_after=now()-interval '2 seconds' where user_id=md5('player5')::uuid;

\ir ../supabase/migrations/202612210022_custom119.sql

create function public.invite119(n int,clock119 int default 300) returns jsonb language sql as $$
 select jsonb_build_object('handle','User'||n,'fen','rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1',
   'side','w','seconds',clock119)
$$;
create function public.key119(x jsonb) returns jsonb language sql as $$
 select jsonb_build_object('id',x->'id','version',x->'version')
$$;
do $$
begin
 assert not has_function_privilege('authenticated','public.academy_custom119(text,text,jsonb)','execute');
 assert not has_function_privilege('anon','public.academy_custom_read119(text,jsonb)','execute');
 assert not has_function_privilege('authenticated','academy_custom119.play(text,text,jsonb)','execute');
 assert not has_function_privilege('authenticated','academy_custom119.service_play(text,text,jsonb)','execute');
 assert not has_table_privilege('authenticated','academy.custom119','select');
 assert not has_table_privilege('service_role','academy.custom119','update');
 assert (select relrowsecurity from pg_class where oid='academy.custom119'::regclass);
 assert academy_push.current118('legacy','','','','');
 assert not academy_push.current118('challenge','x','y','custom:broken','custom:broken');
end $$;

set local role service_role;
do $$
declare a text:=public.actor119(1); b text:=public.actor119(2); c text:=public.actor119(3);
 g jsonb; k jsonb; p jsonb:=public.invite119(2); x integer;
begin
 assert public.academy_custom119(a,'admin','{}')->>'error'='invalid';
 assert public.academy_custom119(null,'list','{}')->>'error'='unavailable';
 assert public.academy_custom119(public.actor119(8),'list','{}')->>'error'='unavailable';
 assert public.academy_custom119(a,'list','{}')->'friends'='["User11","User2","User3","User4","User5"]'::jsonb;
 foreach x in array array[1,6,7,8,9,10,12] loop
   assert public.academy_custom119(a,'invite',public.invite119(x))->>'error'='unavailable';
 end loop;
 assert public.academy_custom119(a,'invite',p||'{"rated":true}')->>'error'='invalid';
 assert public.academy_custom119(a,'invite',p||'{"seconds":60}')->>'error'='invalid';
 assert public.academy_custom119(a,'invite',p||'{"side":"x"}')->>'error'='invalid';
 assert public.academy_custom119(a,'invite',p||'{"fen":"not a position"}')->>'error'='invalid';
 assert public.academy_custom119(a,'invite',p||'{"fen":"rnbqkbnr/pppppppp/8/7/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1"}')->>'error'='invalid';
 g:=public.academy_custom119(a,'invite',p);
 assert g @> '{"host":true,"opponent":"User2","side":"w","status":"pending","moves":[],"version":1,"seconds":300,"whiteMs":300000,"blackMs":300000,"result":null}';
 assert g->>'fen'=p->>'fen' and g::text not like '%u:%';
 k:=public.key119(g);
 perform set_config('fixture.key',k::text,true);
 assert public.academy_custom119(a,'invite',p)->>'error'='conflict';
 assert public.academy_custom119(b,'invite',public.invite119(1))->>'error'='conflict';
 assert public.academy_custom119(c,'read',k)->>'error'='unavailable';
 assert public.academy_custom119(a,'accept',k)->>'error'='unavailable';
 assert public.academy_custom119(b,'cancel',k)->>'error'='state';
 assert public.academy_custom119(a,'decline',k)->>'error'='state';
 assert public.academy_custom119(b,'accept',k-'version')->>'error'='invalid';
 assert public.academy_custom119(b,'read',k-'version') @> '{"host":false,"side":"b","opponent":"User1"}';
end $$;
reset role;
do $$
begin
 assert (select count(*) from academy_push.queue)=1;
 assert (select academy_push.current118(kind,target,actor,ref,dedupe)
    from academy_push.queue where target=public.actor119(2) and actor=public.actor119(1) and ttl=86400);
end $$;
set local role authenticated;
do $$
declare k jsonb:=current_setting('fixture.key')::jsonb;
begin
 perform public.as119(2);
 assert public.academy_custom_read119('list')#>>'{games,0,opponent}'='User1';
 assert public.academy_custom_read119('read',k)->>'host'='false';
 assert public.academy_custom_read119('read',k||'{"actor":"override"}')->>'error'='invalid';
 begin perform public.academy_custom_read119('accept',k);assert false;exception when insufficient_privilege then null;end;
 begin perform public.academy_custom119(public.actor119(2),'accept',k);assert false;exception when insufficient_privilege then null;end;
 perform public.as119(3);
 assert public.academy_custom_read119('read',k)->>'error'='unavailable';
 perform public.as119(2,1);
 begin perform public.academy_custom_read119('list');assert false;exception when insufficient_privilege then null;end;
 perform public.as119(5);
 begin perform public.academy_custom_read119('list');assert false;exception when insufficient_privilege then null;end;
 perform public.as119(7);
 assert public.academy_custom_read119('list')->>'error'='unavailable';
end $$;
reset role;
do $$
declare a text:=public.actor119(1);b text:=public.actor119(2);g jsonb;k jsonb:=current_setting('fixture.key')::jsonb;
begin
 g:=public.academy_custom119(b,'accept',k);
 assert g @> '{"status":"active","version":2}';
 assert not (select academy_push.current118(kind,target,actor,ref,dedupe) from academy_push.queue);
 assert public.academy_custom119(b,'accept',k)->>'error'='stale';
 k:=public.key119(g);
 update academy.custom119 set stamp=clock_timestamp()-interval '10 seconds';
 g:=public.academy_custom119(a,'read',k);
 assert (g->>'blackMs')::integer<=290000 and (g->>'whiteMs')::integer=300000;
 assert (select black_ms from academy.custom119)=300000;
 assert public.academy_custom119(a,'move',k||'{"move":"e2e4"}')->>'error'='turn';
 assert public.academy_custom119(b,'move',k||'{"move":"e7e7"}')->>'error'='invalid';
 assert public.academy_custom119(b,'move',k||'{"move":"e7e5","outcome":"1-0","reason":"Checkmate"}')->>'error'='invalid';
 assert public.academy_custom119(b,'move',k||'{"move":"e7e5","outcome":"0-1","reason":"Time"}')->>'error'='invalid';
 g:=public.academy_custom119(b,'move',k||'{"move":"e7e5"}');
 assert g @> '{"status":"active","moves":["e7e5"],"version":3}' and (g->>'blackMs')::integer<=290000;
 assert public.academy_custom119(b,'move',k||'{"move":"e7e5"}')->>'error'='stale';
 k:=public.key119(g);
 update academy.custom119 set stamp=clock_timestamp()-interval '301 seconds';
 g:=public.academy_custom119(a,'move',k||'{"move":"e2e4"}');
 assert g @> '{"status":"finished","result":"0-1","reason":"Time","moves":["e7e5"],"whiteMs":0,"version":4}';
 assert public.academy_custom119(a,'read',k)=g;
 assert public.academy_custom119(a,'resign',public.key119(g))->>'error'='state';
end $$;

do $$
declare
 a text:=public.actor119(1);b text:=public.actor119(2);c text:=public.actor119(3);
 g jsonb; k jsonb; id119 uuid; starts jsonb[]:='{}';
begin
 perform set_config('fixture.busy','yes',true);
 assert public.academy_custom119(a,'invite',public.invite119(2))->>'error'='limit';
 perform set_config('fixture.busy','no',true);
 perform set_config('fixture.badpush','yes',true);
 g:=public.academy_custom119(a,'invite',public.invite119(2));
 assert g->>'status'='pending';
 assert public.academy_custom119(a,'cancel',public.key119(g))->>'status'='cancelled';
 perform set_config('fixture.badpush','no',true);
 g:=public.academy_custom119(a,'invite',public.invite119(2));
 assert public.academy_custom119(b,'decline',public.key119(g))->>'status'='declined';
 g:=public.academy_custom119(a,'invite',public.invite119(2));
 update academy.custom119 set created_at=now()-interval '25 hours' where id=(g->>'id')::uuid;
 assert public.academy_custom119(b,'read',public.key119(g)) @> '{"status":"cancelled","version":2,"reason":"Invitation expired"}';
 assert public.academy_custom119(b,'accept',public.key119(g))->>'error'='stale';
 -- Untimed games never flag. A guest can be White.
 g:=public.academy_custom119(a,'invite',public.invite119(2,0)||'{"side":"b"}');
 g:=public.academy_custom119(b,'accept',public.key119(g));
 assert g @> '{"status":"active","side":"w","whiteMs":0,"blackMs":0}';
 update academy.custom119 set stamp=now()-interval '35 days' where id=(g->>'id')::uuid;
 g:=public.academy_custom119(a,'move',public.key119(g)||'{"move":"e7e5"}');
 assert g @> '{"status":"active","moves":["e7e5"],"side":"b"}';
 g:=public.academy_custom119(b,'resign',public.key119(g));
 assert g @> '{"status":"finished","result":"0-1","reason":"Resignation"}';

 -- A validated mate from a non-standard position.
 g:=public.academy_custom119(a,'invite',public.invite119(2,180)||
   '{"fen":"rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 1"}');
 g:=public.academy_custom119(b,'accept',public.key119(g));
 g:=public.academy_custom119(b,'move',public.key119(g)||'{"move":"d8h4","outcome":"0-1","reason":"Checkmate"}');
 assert g @> '{"status":"finished","result":"0-1","reason":"Checkmate","moves":["d8h4"]}';
 -- Black has only a king, so a White flag is a draw.
 g:=public.academy_custom119(a,'invite',public.invite119(2,180)||'{"fen":"k7/8/8/8/8/8/8/4K2R w - - 0 1"}');
 g:=public.academy_custom119(b,'accept',public.key119(g));
 update academy.custom119 set stamp=now()-interval '4 minutes' where id=(g->>'id')::uuid;
 assert public.academy_custom119(a,'list','{}')#>>'{games,0,result}'='1/2-1/2';
 assert public.academy_custom119(b,'read',public.key119(g)) @> '{"status":"finished","result":"1/2-1/2","whiteMs":0}';

 -- Limits hold across both seats. Reclaim capacity when a board finishes.
 for i in 2..4 loop
   g:=public.academy_custom119(a,'invite',public.invite119(i,0));
   assert g->>'status'='pending';
   starts:=array_append(starts,public.key119(g));
 end loop;
 assert public.academy_custom119(a,'invite',public.invite119(5))->>'error'='limit';
 for i in 2..4 loop
   g:=public.academy_custom119(public.actor119(i),'accept',starts[i-1]);
   assert g->>'status'='active';
   starts[i-1]:=public.key119(g);
 end loop;
 assert public.academy_custom119(public.actor119(5),'invite',public.invite119(1))->>'error'='limit';
 g:=public.academy_custom119(a,'resign',starts[1]);
 assert g->>'status'='finished';
 g:=public.academy_custom119(public.actor119(5),'invite',public.invite119(1));
 assert g->>'status'='pending';
 update academy.connections set blocked=true where src=a and dst=c;
 assert public.academy_custom119(a,'read',starts[2])->>'error'='unavailable';
 assert public.academy_custom119(c,'move',starts[2]||'{"move":"e7e5"}')->>'error'='unavailable';
 assert jsonb_array_length(public.academy_custom119(c,'list','{}')->'games')=0;
 delete from academy.connections where src=c and dst=a;
 assert not exists(select from academy.custom119 x where c in (x.host,x.guest));
 assert (select count(*) from academy.custom119 where status='active')=1;
end $$;

rollback;
\ir learning244.sql
