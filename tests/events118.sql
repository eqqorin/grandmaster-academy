-- Disposable PostgreSQL / PGlite only. No network, keys or real profiles.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts=on;
set local timezone='Asia/Tokyo';
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema academy;
create schema academy_beta;
create schema academy_shorts;
create schema academy_push;
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,
  is_anonymous boolean default false,deleted_at timestamptz,banned_until timestamptz);
create table academy.players(id text primary key,handle text unique);
create table academy.dashboard_admins(user_id uuid primary key);
create table academy.games(id uuid primary key,kind text,w text,b text,reserved text,
  moves text[] default '{}', result text,seconds integer,stamp timestamptz default now(),
  white_ms bigint default 60000,black_ms bigint default 60000);
create table academy.connections(src text,dst text,blocked boolean);
create function academy.blocked_pair(a text,b text) returns boolean language sql as $$
 select exists(select from academy.connections where blocked and (src=a and dst=b or dst=a and src=b))
$$;
create table academy.dm112(id uuid primary key,sender text,recipient text,
  reported boolean default false,read_at timestamptz,body text);
create table academy.mutes113(owner_id text,peer text);
create table academy.tickets(id uuid primary key,owner_key text,body text,reply text,resolved timestamptz);
create table academy_beta.applications(id uuid primary key,status text);
create table academy_beta.rewards(application_id uuid,stage text);
create table academy_beta.cohort(availability text);
create table academy_shorts.posts(day date,slot integer);
create table academy_shorts.runs(day date,slot integer,uid uuid);
create table academy_shorts.publisher(singleton boolean,uid uuid);
create table academy.event117(id uuid primary key,host text,starts timestamptz,ends timestamptz);
create table academy.rush_runs(player text,mode text,phase text,score integer,ended timestamptz,deadline timestamptz);
create table academy.rewards115(player text,last_day date,streak integer,chest_day date);
create table public.academy_progress(owner uuid primary key,payload jsonb);
create table academy_push.devices(id uuid default gen_random_uuid(),player text,topics text[],enabled boolean default true);
create table academy_push.events(kind text,target text,actor text,ref text,dedupe text primary key check(length(dedupe)<=160),ttl integer check(ttl>0));
create function academy_push.emit(kind text,target text,actor text,ref text,dedupe text,ttl int) returns void
language plpgsql as $$
begin
  if current_setting('events.fail',true)='on' then raise exception 'simulated queue outage'; end if;
  insert into academy_push.events values($1,$2,$3,$4,$5,$6) on conflict do nothing;
end $$;
\ir ../supabase/migrations/202612210011_weekly115.sql
\ir ../supabase/migrations/202612210019_events118.sql
create function public.fresh(k text,p text) returns boolean language sql as $$
  select exists(select from academy_push.events e where e.kind=k and e.target in (p,'admin','*')
    and academy_push.current118(e.kind,p,e.actor,e.ref,e.dedupe))
$$;
insert into auth.users(id,email_confirmed_at) select md5('member'||i)::uuid,now()-interval '5 days' from generate_series(1,5) i;
insert into academy.players select 'u:'||md5('member'||i)::uuid,'Player'||i from generate_series(1,5) i;
insert into academy.dashboard_admins values(md5('member1')::uuid);
insert into academy_shorts.publisher select true,user_id from academy.dashboard_admins;
insert into academy_beta.cohort values('open');
do $$
<<old_name>>
declare
 a text:='u:'||md5('member1')::uuid;
 b text:='u:'||md5('member2')::uuid;
 c text:='u:'||md5('member3')::uuid;
 g uuid:=gen_random_uuid();
 i uuid:=gen_random_uuid();
 m uuid:=gen_random_uuid();
 today date:=(now() at time zone 'America/Los_Angeles')::date;
begin
 assert not has_function_privilege('authenticated','academy_push.scheduled()','execute');
 assert not has_function_privilege('anon','academy_push.current118(text,text,text,text,text)','execute');
 assert not has_table_privilege('authenticated','academy_push.cup118','select');
 assert academy_push.current118('announcement',a,null,'','sample');
 assert not academy_push.current118('invented',a,null,'','sample');
 assert not academy_push.current118('challenge',a,b,'bad','bad');
 perform academy_push.scheduled();
 assert not exists(select from academy_push.events);
 insert into academy_push.devices(player,topics) values(a,'{registration,test,ticket,application}'),
   (b,'{support,streak,overtaken,report,chest,founder}'),(b,'{chest}'),(c,'{chest,report,streak}');
 insert into academy.games(id,kind,w,seconds) values(g,'queue',a,300);
 assert public.fresh('search',b) and not public.fresh('search',a);
 update academy.games set stamp=now()-interval '3 minutes' where id=g;
 assert not public.fresh('search',b);
 update academy.games set w=old_name.b,b=a,stamp=now() where id=g;
 assert not public.fresh('search',c) and public.fresh('match',a) and public.fresh('match',b);
 update academy.games set moves='{e2e4}' where id=g;
 assert not exists(select from academy_push.events where kind='turn');
 update academy.games set result='1-0' where id=g;
 assert not public.fresh('match',b);
 insert into academy.games(id,kind,w,seconds) values(i,'friend',a,86400);
 assert not exists(select from academy_push.events where kind='challenge');
 update academy.games set reserved=old_name.b where id=i;
 assert public.fresh('challenge',b) and not public.fresh('challenge',c);
 update academy.games set b=reserved where id=i;
 assert not public.fresh('challenge',b);
 update academy.games set moves='{e2e4}' where id=i;
 assert public.fresh('turn',b) and not public.fresh('turn',a);
 update academy.games set moves='{e2e4,e7e5}' where id=i;
 assert public.fresh('turn',a) and not public.fresh('turn',b);
 update academy.games set moves='{e2e4,e7e5,g1f3}',result='1-0' where id=i;
 assert not public.fresh('turn',a);
 assert (select count(*) from academy_push.events where kind='turn')=2;
 insert into academy.games(id,kind,w,reserved,seconds) values(m,'rematch',c,b,180);
 assert public.fresh('challenge',b);
 update academy.games set result='cancelled' where id=m;
 assert not public.fresh('challenge',b);
 perform set_config('events.fail','on',true);
 insert into academy.games(id,kind,w,seconds) values(gen_random_uuid(),'queue',a,300);
 assert (select count(*) from academy.games)=4;
 perform set_config('events.fail','off',true);

 insert into academy.connections values(a,b,false);
 assert public.fresh('friend',b);
 insert into academy.connections values(b,a,false);
 assert not public.fresh('friend',b) and not public.fresh('friend',a);
 insert into academy.dm112(id,sender,recipient,body) values(m,a,b,'private content');
 assert public.fresh('dm',b) and not public.fresh('dm',c);
 insert into academy.mutes113 values(b,a);
 assert not public.fresh('dm',b);
 delete from academy.mutes113;
 update academy.dm112 set read_at=now();
 assert not public.fresh('dm',b);
 insert into academy.tickets(id,owner_key,body) values(i,encode(sha256(convert_to('support-v1:'||b,'UTF8')),'hex'),'private content');
 assert public.fresh('ticket',a) and not public.fresh('ticket',b);
 update academy.tickets set reply='private content',resolved=now();
 assert not public.fresh('ticket',a) and public.fresh('support',b) and not public.fresh('support',c);
 assert not exists(select from academy_push.events e where e::text like '%private content%');
 insert into academy_beta.applications values(i,'pending');
 assert public.fresh('application',a);
 update academy_beta.applications set status='accepted';
 assert not public.fresh('application',a);
 insert into academy_beta.rewards values(i,'active');
 assert not public.fresh('test',a);
 update academy_beta.rewards set stage='review';
 assert public.fresh('test',a) and not public.fresh('test',b);
 update academy_beta.rewards set stage='paid';
 assert not public.fresh('test',a);
 insert into academy_shorts.posts values(today,1),(today,2),(today,3);
 assert (select count(*) from academy_push.events where kind='youtube')=1 and public.fresh('youtube',b);
 insert into academy_shorts.runs select day,slot,md5('member2')::uuid from academy_shorts.posts;
 assert not public.fresh('youtube',b);
end $$;

do $$
declare
 a text:='u:'||md5('member1')::uuid;
 b text:='u:'||md5('member2')::uuid;
 c text:='u:'||md5('member3')::uuid;
 d text:='u:'||md5('member4')::uuid;
 monday date:=date_trunc('week',now() at time zone 'America/Los_Angeles')::date;
 morning timestamptz:=(monday+time '09:01') at time zone 'America/Los_Angeles';
begin
 update auth.users set email_confirmed_at=now() where id=md5('member4')::uuid;
 update auth.users set email_confirmed_at=now(),is_anonymous=true where id=md5('member5')::uuid;
 insert into academy.event117 values(gen_random_uuid(),a,now()+interval '8 minutes',now()+interval '38 minutes');
 perform academy_push.scheduled();
 perform academy_push.scheduled();
 assert (select count(*) from academy_push.events where kind='registration')=1;
 assert public.fresh('registration',a) and not public.fresh('registration',c);
 assert public.fresh('founder',b);
 delete from academy.event117;
 assert not public.fresh('founder',b);
 delete from academy_push.events where kind in ('chest','report','streak');
 insert into academy.rewards115 values(b,monday-1,4,monday-1),(c,monday,8,monday);
 insert into public.academy_progress values(md5('member2')::uuid,
    jsonb_build_object('training85',jsonb_build_object('memory85',jsonb_build_array(
      jsonb_build_object('day',monday-date '1970-01-01'-1,'moves','e2e4 e7e5',
        'source','game.1','side','b','all','{"n":1,"score":95}'::jsonb,'blunders',0))))),
   (md5('member3')::uuid,'{"training85":{"memory85":{"day":"broken record"}}}');
 assert academy_push.has_report118(b,monday);
 assert not academy_push.has_report118(b,monday-7);
 assert not academy_push.has_report118(c,monday);
 perform academy_push.reminders118(morning);
 perform academy_push.reminders118(morning+interval '1 minute');
 perform academy_push.reminders118(morning+interval '1 hour');
 perform academy_push.reminders118(morning+interval '11 hours');
 assert (select count(*) from academy_push.events where kind in ('chest','report','streak'))=3;
 assert not exists(select from academy_push.events where kind in ('chest','report','streak') and target<>b);
 assert academy_push.current118('report',b,null,'','report:'||date_trunc('week',now() at time zone 'UTC')::date||':'||b)
    = (monday=date_trunc('week',now() at time zone 'UTC')::date);
 update academy.rewards115 set last_day=(now() at time zone 'America/Los_Angeles')::date-1,chest_day=null where player=b;
 assert academy_push.current118('chest',b,null,'','chest:'||(now() at time zone 'America/Los_Angeles')::date||':'||b);
 assert academy_push.current118('streak',b,null,'','streak:'||(now() at time zone 'America/Los_Angeles')::date||':'||b);
 update academy.rewards115 set last_day=(now() at time zone 'America/Los_Angeles')::date,
    chest_day=(now() at time zone 'America/Los_Angeles')::date where player=b;
 assert not academy_push.current118('chest',b,null,'','chest:'||(now() at time zone 'America/Los_Angeles')::date||':'||b);
 assert not academy_push.current118('streak',b,null,'','streak:'||(now() at time zone 'America/Los_Angeles')::date||':'||b);

 insert into academy.rush_runs values(b,'3','mixed',7,now(),now()),(c,'3','mixed',5,now(),now());
 perform academy_push.rankings118();
 assert not exists(select from academy_push.events where kind='overtaken');
 insert into academy.rush_runs values(c,'3','mixed',7,now(),now()),(a,'5','mixed',20,now(),now()),
   (a,'3','mixed',17,null,now()+interval '1 minute'),(c,'3','end',25,now(),now());
 perform academy_push.rankings118();
 assert not exists(select from academy_push.events where kind='overtaken');
 -- A new top single-day result on an expired run passes the member.
 insert into academy.rush_runs values(c,'3','mixed',8,null,now());
 perform academy_push.rankings118();
 perform academy_push.rankings118();
 assert public.fresh('overtaken',b);
 assert (select count(*) from academy_push.events where kind='overtaken' and actor=c)=1;
 insert into academy.rush_runs values(b,'3','mixed',10,now(),now());
 perform academy_push.rankings118();
 assert not public.fresh('overtaken',b);
 insert into academy.connections values(b,d,true);
 insert into academy.rush_runs values(d,'3','mixed',12,now(),now());
 perform academy_push.rankings118();
 assert (select count(*) from academy_push.events where kind='overtaken')=1;
end $$;

rollback;