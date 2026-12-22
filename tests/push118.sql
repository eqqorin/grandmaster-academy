-- Isolated PostgreSQL/PGlite test only. Never call external services.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts=on;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema academy;
create schema net;
create schema cron;
create schema vault;
create function auth.jwt() returns jsonb language sql stable as $$
 select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create function public.as118(i integer,s integer default null) returns void language sql as $$
 select set_config('request.jwt.claims',jsonb_build_object('sub',md5('person'||i)::uuid,
 'session_id',md5('session'||coalesce(s,i))::uuid)::text,true)
$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,
 is_anonymous boolean,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid);
create table academy.dashboard_admins(user_id uuid primary key);
create table academy.players(id text primary key,handle text);
create table academy.connections(src text,dst text,blocked boolean);
create function academy.consume(text,integer,interval) returns boolean language sql as $$select true$$;
create function academy.blocked_pair(a text,b text) returns boolean language sql as $$
 select exists(select from academy.connections where blocked and (src=a and dst=b or dst=a and src=b))
$$;
insert into auth.users select md5('person'||i)::uuid,case when i<3 then now() end,null,false,null
 from generate_series(0,3)i;
insert into auth.sessions select md5('session'||i)::uuid,md5('person'||i)::uuid from generate_series(0,3)i;
insert into academy.dashboard_admins values(md5('person0')::uuid);
insert into academy.players select 'u:'||md5('person'||i)::uuid,'Fixture'||i from generate_series(0,3)i;

-- These stand-ins can only write inside this transaction.
create table vault.decrypted_secrets(name text primary key,decrypted_secret text);
create function vault.create_secret(text,text,text) returns void language sql as $$
 insert into vault.decrypted_secrets values($2,$1)
$$;
create table net.local_log(headers jsonb,body jsonb);
create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer)
 returns bigint language sql as $$insert into net.local_log values($2,$3);select 118::bigint$$;
create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;

\ir ../supabase/migrations/202612210018_push118.sql
create function academy_push.scheduled() returns void language plpgsql as $$begin return;end$$;
\ir ../supabase/migrations/202612210020_dispatch118.sql
\ir ../supabase/migrations/202612210021_wake118.sql
create function public.sample118(i int) returns jsonb language sql as $$
 select jsonb_build_object('subscription',jsonb_build_object(
   'endpoint','https://fcm.googleapis.com/fcm/fixture-only-'||i,
   'keys',jsonb_build_object('p256dh','B'||repeat('a',86),'auth',repeat('d',22))),
   'topics',jsonb_build_array('dm','announcement','turn'),'quiet',false,'zone','UTC','start','22:00','end','08:00')
$$;
do $$
begin
 assert not has_function_privilege('anon','public.academy_push118(text,jsonb)','execute');
 assert not has_function_privilege('authenticated','public.academy_dispatch118(text,jsonb)','execute');
 assert not has_function_privilege('authenticated','academy_push.take118()','execute');
 assert not has_function_privilege('authenticated','academy_push.wake()','execute');
 assert not exists(select from pg_class where relnamespace='academy_push'::regnamespace and relkind='r'
    and (not relrowsecurity or has_table_privilege('authenticated',oid,'select,insert,update,delete')
    or has_table_privilege('anon',oid,'select,insert,update,delete')));
 perform public.as118(1);
 assert public.academy_push118('save',public.sample118(1))->>'error'='unavailable';
end$$;
set local role service_role;
select public.academy_dispatch118('initialize',jsonb_build_object('publicKey','B'||repeat('k',86),'privateKey',repeat('x',43)));
reset role;
set local role authenticated;
do $$
declare
 item jsonb:=public.sample118(1); ep jsonb:=jsonb_build_object('endpoint',item#>>'{subscription,endpoint}');
 r jsonb; topic text; post jsonb:=jsonb_build_object('title','Local test','body','Hello','nonce',gen_random_uuid());
begin
 perform public.as118(0,1);
 begin perform public.academy_push118('settings');assert false;exception when insufficient_privilege then null;end;
 perform public.as118(3);
 begin perform public.academy_push118('settings');assert false;exception when insufficient_privilege then null;end;
 perform public.as118(1);
 begin perform public.academy_push118('broadcast',post);assert false;exception when insufficient_privilege then null;end;
 assert public.academy_push118('save',jsonb_set(item,'{subscription,endpoint}',
   '"https://example.invalid/unsupported/fixture"'))->>'error'='subscription';
 assert public.academy_push118('save',jsonb_set(item,'{subscription,keys,auth}','"bad"'))->>'error'='subscription';
 assert public.academy_push118('save',item||'{"quiet":true,"end":"22:00"}')->>'error'='quiet';
 assert public.academy_push118('save',item||'{"zone":"Invalid/Zone"}')->>'error'='quiet';
 assert public.academy_push118('save',item||'{"topics":[]}')->>'error'='topics';
 foreach topic in array array['registration','application','test','ticket','unknown','dm'] loop
   assert public.academy_push118('save',item||jsonb_build_object('topics',jsonb_build_array('dm',topic)))->>'error'='topics';
 end loop;
 r:=public.academy_push118('save',item);
 assert r->>'admin'='false' and r->>'audience'='0' and r#>>'{device,id}' is not null;
 assert not (r->'device'?|array['keys','endpoint','player','sid']);
 assert public.academy_push118('save',item)=r;
 perform public.as118(2);
 assert public.academy_push118('settings',ep)->'device'='null'::jsonb;
 assert public.academy_push118('save',item)->>'error'='subscription';
 perform public.academy_push118('disable',ep);
 perform public.as118(1);
 assert public.academy_push118('settings',ep)=r;
 perform public.as118(0);
 r:=public.academy_push118('save',public.sample118(0)||'{"topics":["registration","ticket","announcement"]}');
 assert r->>'admin'='true' and r->>'audience'='1';
 assert public.academy_push118('broadcast',post)->>'error'='confirm';
 post:=post||'{"confirm":true}';
 assert public.academy_push118('broadcast',post||jsonb_build_object('body',repeat('a',181)))->>'error'='confirm';
 assert public.academy_push118('broadcast',post)->>'queued'='1';
 assert public.academy_push118('broadcast',post)->>'error'='cooldown';
 assert public.academy_push118('broadcast',post||jsonb_build_object('nonce',gen_random_uuid()))->>'error'='cooldown';
end$$;
reset role;
-- Claims consume a single-use wakeup ticket. Nothing in the stubbed wake
-- body identifies a player or contains a device subscription.
do $$
declare
 wake jsonb; result jsonb; current_id uuid; stale uuid:=gen_random_uuid();
begin
 assert (select count(*) from net.local_log)=1;
 assert (select body='{}'::jsonb and headers?'x-academy-wake' from net.local_log);
 select jsonb_build_object('token',headers->>'x-academy-wake') into wake from net.local_log;
 insert into academy_push.wakes(token,created) values(stale,now()-interval '2 minutes');
 assert public.academy_dispatch118('claim',jsonb_build_object('token',stale))->>'denied'='true';
 result:=public.academy_dispatch118('claim',wake);
 assert result->>'privateKey'=repeat('x',43);
 assert jsonb_array_length(result->'items')=1 and result#>>'{items,0,kind}'='announcement'
   and result#>>'{items,0,body}'='Hello' and result#>>'{items,0,attempt}'='1';
 assert public.academy_dispatch118('claim',wake)->>'denied'='true';
 assert academy_push.take118()='[]'::jsonb;
 current_id:=(result#>>'{items,0,id}')::uuid;
 perform public.academy_dispatch118('finish',jsonb_build_object('results',
   jsonb_build_array(jsonb_build_object('id',current_id,'attempt',1,'status',429))));
 assert (select available=now()+interval '300 seconds' from academy_push.outbox where id=current_id);
 update academy_push.outbox set available=now() where id=current_id;
 assert academy_push.take118()#>>'{0,attempt}'='2';
 perform academy_push.finish118(jsonb_build_array(jsonb_build_object('id',current_id,'attempt',1,'status',201)));
 assert (select available>now() from academy_push.outbox where id=current_id);
 perform academy_push.finish118(jsonb_build_array(jsonb_build_object('id',current_id,'attempt',2,'status',503)));
 assert (select available=now()+interval '120 seconds' from academy_push.outbox where id=current_id);
 update academy_push.outbox set available=now() where id=current_id;
 assert academy_push.take118()#>>'{0,attempt}'='3';
 perform academy_push.finish118(jsonb_build_array(jsonb_build_object('id',current_id,'attempt',3,'status',503)));
 assert (select available is null from academy_push.outbox where id=current_id);
end$$;

do $$
declare
 me text:='u:'||md5('person1')::uuid; other text:='u:'||md5('person2')::uuid;
 d academy_push.devices; t time:=(now() at time zone 'UTC')::time;
 first_alert jsonb; flag jsonb; body jsonb:=public.sample118(1);
begin
 select * into strict d from academy_push.devices where player=me;
 d.quiet:=true;
 assert not academy_push.awake(d,'2026-12-20 22:00Z');
 assert not academy_push.awake(d,'2026-12-21 07:59Z');
 assert academy_push.awake(d,'2026-12-21 08:00Z');
 update academy_push.devices set quiet=true,starts=t-interval '1 hour',ends=t+interval '1 hour' where id=d.id;
 perform academy_push.emit('turn',me,other,'','overnight',7200);
 perform academy_push.emit('turn',me,other,'','short',120);
 assert academy_push.take118()='[]'::jsonb;
 assert (select available=now()+interval '1 hour' and attempts=0 from academy_push.outbox where dedupe='overnight');
 assert (select available is null from academy_push.outbox where dedupe='short');
 update academy_push.devices set quiet=false where id=d.id;
 update academy_push.outbox set available=now(),expires=now()-interval '1 second' where dedupe='overnight';
 assert academy_push.take118()='[]'::jsonb;
 perform academy_push.emit('dm',me,other,'','pending',300);
 perform academy_push.emit('dm',me,other,'','later',300);
 assert (select count(*) from academy_push.outbox where kind='dm')=1;
 insert into academy.connections values(other,me,true);
 assert academy_push.take118()='[]'::jsonb;
 perform academy_push.emit('turn',me,other,'','blocked',60);
 perform academy_push.emit('turn',me,me,'','self',60);
 perform academy_push.emit('turn',me,null,'','zero',0);
 assert not exists(select from academy_push.outbox where dedupe in ('blocked','self','zero'));
 delete from academy.connections;
 perform academy_push.emit('turn',me,null,'','optout',300);
 perform public.as118(1);
 perform public.academy_push118('save',body||'{"topics":["dm"]}');
 assert academy_push.take118()='[]'::jsonb;
 perform academy_push.emit('ticket','admin',null,'','admin-only',300);
 assert (select count(*) from academy_push.outbox where dedupe='admin-only')=1;
 delete from academy.dashboard_admins;
 assert academy_push.take118()='[]'::jsonb;
 perform public.academy_push118('save',body);
 perform academy_push.emit('turn',me,other,'','new',100000);
 perform academy_push.emit('turn',me,other,'','new',100000);
 first_alert:=academy_push.take118();
 assert jsonb_array_length(first_alert)=1;
 assert (first_alert#>>'{0,expires}')::bigint=floor(extract(epoch from now()+interval '1 day')*1000)::bigint;
 perform academy_push.finish118(jsonb_build_array((first_alert->0)||'{"status":410}'::jsonb));
 assert not exists(select from academy_push.devices where id=d.id);
 assert not exists(select from academy_push.outbox where device=d.id);
 perform public.academy_push118('save',body);
 perform academy_push.emit('turn',me,null,'','disable',300);
 assert public.academy_push118('disable',jsonb_build_object('endpoint',body#>>'{subscription,endpoint}'))->>'disabled'='true';
 assert not exists(select from academy_push.devices where player=me);
 assert not exists(select from academy_push.outbox where dedupe='disable');
 delete from auth.sessions where user_id=md5('person0')::uuid;
 assert not exists(select from academy_push.devices);
 perform academy_push.tick118();
end$$;
rollback;

