-- Disposable CI database only. No Supabase project or member data required.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts=on;
set local timezone='Asia/Tokyo';
create schema auth;
create schema academy;
create role anon nologin;
create role authenticated nologin;
grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('cup.uid',true),'')::uuid
$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,
  is_anonymous boolean default false,banned_until timestamptz);
create table academy.players(id text primary key,handle text unique);
create table academy.rush_runs(
  player text references academy.players(id),mode text,phase text,score integer,ended timestamptz,deadline timestamptz
);
insert into auth.users(id,email_confirmed_at)
  select md5('fixture'||i)::uuid,case when i<4 then now() end from generate_series(1,4) i;
insert into academy.players select 'u:'||md5('fixture'||i)::uuid,'Player'||i from generate_series(1,4) i;
\ir ../supabase/migrations/202612210011_weekly115.sql

do $$
declare
  a text:='u:'||md5('fixture1')::uuid;
  b text:='u:'||md5('fixture2')::uuid;
  c text:='u:'||md5('fixture3')::uuid;
  m date:=date_trunc('week',now() at time zone 'America/Los_Angeles')::date;
  start115 timestamptz:=m::timestamp at time zone 'America/Los_Angeles';
  mon timestamptz:=(m-7)::timestamp at time zone 'America/Los_Angeles';
  tue timestamptz:=(m-6)::timestamp at time zone 'America/Los_Angeles';
begin
  assert (select monday from academy.weekly_launch115)=m;
  insert into academy.rush_runs values
    -- Only Monday's best counts. An expired run on Tuesday counts while offline.
    (a,'3','mixed',10,mon,mon+interval '1 minute'),
    (a,'3','mixed',9,tue-interval '1 second',tue+interval '1 minute'),
    (a,'3','mixed',5,null,tue),
    (b,'3','mixed',15,start115-interval '1 microsecond',start115),
    (c,'3','mixed',8,tue,tue),
    (c,'3','mixed',0,mon,mon),
    (c,'3','end',90,mon,mon),
    (c,'survival','mixed',80,mon,mon),
    (c,'5','mixed',70,mon,mon),
    -- Current week counts exactly at midnight, but has no final winner yet.
    (c,'3','mixed',16,start115,start115+interval '2 minutes'),
    (a,'3','mixed',7,start115,start115+interval '2 minutes'),
    (a,'3','mixed',70,null,now()+interval '1 minute'),
    -- Before the fixture's competition launch.
    (b,'3','mixed',40,mon-interval '1 second',mon);
  assert academy.weekly_wins115(a)=0;
  assert not exists(select from academy.weekly_scores115(m-7,m));
  update academy.weekly_launch115 set monday=m-7;
  -- Previously tied champions are recognized without any active session.
  assert academy.weekly_wins115(a)=1 and academy.weekly_wins115(b)=1;
  assert academy.weekly_wins115(c)=0;
  assert (select count(*) from academy.weekly_scores115(m-7,m))=3;
  assert (select bests from academy.weekly_scores115(m-7,m) where player=a)='{"1":10,"2":5}';
  assert not has_table_privilege('authenticated','academy.weekly_launch115','update');
  assert not has_table_privilege('authenticated','academy.rush_runs','insert');
  assert not has_function_privilege('anon','public.academy_weekly115()','execute');
  assert not has_function_privilege('authenticated','academy.weekly_wins115(text)','execute');
  assert not has_function_privilege('authenticated','academy.weekly_scores115(date,date)','execute');
end $$;

set local role authenticated;
do $$
declare data jsonb;
begin
  assert public.academy_weekly115()->>'error'='membership';
  perform set_config('cup.uid',md5('fixture4')::uuid::text,true);
  assert public.academy_weekly115()->>'error'='membership';
  perform set_config('cup.uid',md5('fixture1')::uuid::text,true);
  data:=public.academy_weekly115();
  assert data->>'active'='cup';
  assert data->'bests'='{"1":7}';
  assert data#>>'{current,0,handle}'='Player3' and data#>>'{current,0,points}'='16';
  assert data#>>'{current,1,mine}'='true' and data#>>'{current,1,place}'='2';
  assert data#>>'{previous,0,days}'='2' and data#>>'{previous,0,points}'='15';
  assert data#>>'{previous,0,place}'='1' and data#>>'{previous,1,place}'='1';
  assert data#>>'{previous,2,place}'='3';
  assert data::text not like '%u:%' and (data->>'refreshMs')::int between 1 and 90000000;
end $$;
reset role;
do $$
declare a text:='u:'||md5('fixture1')::uuid;
begin
  update academy.weekly_launch115 set monday=date '2024-03-04';
  insert into academy.rush_runs values
    -- Pacific daylight saving starts and ends. Monday boundaries must shift.
    (a,'3','mixed',7,null,'2024-03-11 06:59:59+00'),
    (a,'3','mixed',8,null,'2024-03-11 07:00:00+00'),
    (a,'3','mixed',9,null,'2024-11-04 07:59:59+00'),
    (a,'3','mixed',10,null,'2024-11-04 08:00:00+00');
  assert (select bests from academy.weekly_scores115('2024-03-04','2024-03-11'))='{"7":7}';
  assert (select bests from academy.weekly_scores115('2024-03-11','2024-03-18'))='{"1":8}';
  assert (select bests from academy.weekly_scores115('2024-10-28','2024-11-04'))='{"7":9}';
  assert (select bests from academy.weekly_scores115('2024-11-04','2024-11-11'))='{"1":10}';
  assert academy.weekly_wins115(a)=5;
end $$;
rollback;
