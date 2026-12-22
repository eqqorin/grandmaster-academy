-- Disposable PostgreSQL / PGlite only. All players and matches are local fixtures.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
create schema academy;
create schema auth;
create role anon nologin;
create role authenticated nologin;
grant usage on schema academy,auth to authenticated;

create table auth.users(id uuid primary key,created_at timestamptz,email_confirmed_at timestamptz,
                         is_anonymous boolean default false,deleted_at timestamptz,banned_until timestamptz);
create table academy.players(id text primary key,handle text);
create table academy.guest_limits(bucket text primary key,hits integer,expires_at timestamptz);
create table academy.connections(src text,dst text,blocked boolean);
create table academy.games(id uuid primary key default gen_random_uuid(),w text,b text,kind text,
  result text,reason text,moves text[] default '{}',stamp timestamptz default clock_timestamp());
create function auth.uid() returns uuid stable language sql as $$
  select nullif(current_setting('test.uid',true),'')::uuid
$$;
create function public.test_player(i int) returns text language sql as $$
  select 'u:'||md5('referrals'||i)::uuid
$$;
create function public.test_identity(i int) returns void language plpgsql as $$
begin
  perform set_config('test.uid',md5('referrals'||i)::uuid::text,true);
end $$;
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

\ir ../supabase/migrations/202612210012_referral115.sql

-- Two inviters, several new accounts, a previous account, an unverified
-- account and one banned player. Only recipient-side user IDs are set.
insert into auth.users(id,created_at,email_confirmed_at)
  select md5('referrals'||i)::uuid,now()-case when i in (0,1,7) then interval '30 days'
    when i=6 then interval '25 hours' when i=9 then interval '5 hours' else interval '1 hour' end,
    case when i<>8 then now() end from generate_series(0,12) i;
update auth.users set banned_until=now()+interval '1 day' where id=md5('referrals12')::uuid;
insert into academy.players select public.test_player(i),'Player'||i from generate_series(0,12) i;
insert into academy.connections values(public.test_player(11),public.test_player(0),true);

set local role authenticated;
do $$
declare x jsonb; i int;
begin
  assert not has_function_privilege('anon','public.academy_referral115(text,jsonb)','execute');
  assert not has_function_privilege('authenticated','academy.referral_count115(text)','execute');
  assert not has_table_privilege('authenticated','academy.referrals115','select,insert,update,delete');
  assert not has_table_privilege('anon','academy.referral_codes115','select,insert,update,delete');
  foreach i in array array[null,8,12]::integer[] loop
    if i is not null then perform public.test_identity(i);end if;
    begin
      perform public.academy_referral115('status');
      assert false,'Unauthenticated, unverified or banned user accepted';
    exception when raise_exception then assert sqlerrm='Sign in required';end;
  end loop;
  perform public.test_identity(0);
  x:=public.academy_referral115('status');
  assert x->>'code' ~ '^[A-F0-9]{12}$' and x->>'qualified'='0' and x->>'canClaim'='false',x;
  assert public.academy_referral115('status')->>'code'=x->>'code';
  perform public.test_identity(1);
  assert public.academy_referral115('status')->>'code'<>x->>'code';
end $$;
reset role;
update academy.referral_codes115 set code=case when player=public.test_player(0) then 'ABC000000001' else 'ABC000000002' end,
  issued_at=now()-interval '3 hours';
insert into academy.games(id,w,b,kind)
  values(md5('ongoing')::uuid,public.test_player(2),public.test_player(7),'queue');

set local role authenticated;
do $$
declare x jsonb; code_a jsonb:='{"code":"abc000000001"}'; code_b jsonb:='{"code":"ABC000000002"}'; i int;
begin
  foreach i in array array[6,9,11] loop
    perform public.test_identity(i);
    assert public.academy_referral115('claim',code_a)->>'error'='unavailable';
  end loop;
  perform public.test_identity(2);
  x:=public.academy_referral115('status');
  assert x->>'canClaim'='true';
  assert public.academy_referral115('claim',jsonb_build_object('code',x->>'code'))->>'error'='unavailable';
  assert public.academy_referral115('claim','{"code":"bad!"}')->>'error'='invalid';
  x:=public.academy_referral115('claim',code_a||'{"actor":"fake","qualified":3}');
  assert x->>'claimed'='true' and x->>'canClaim'='false' and x->>'credited'='false',x;
  assert public.academy_referral115('claim',code_a)->>'claimed'='true';
  assert public.academy_referral115('claim',code_b)->>'error'='unavailable';
  foreach i in array array[3,4] loop
    perform public.test_identity(i);
    assert public.academy_referral115('claim',code_a)->>'claimed'='true';
  end loop;
  perform public.test_identity(0);
  assert public.academy_referral115('status')->>'pending'='3';
end $$;
reset role;

do $$
declare referrer text:=public.test_player(0); two text:=public.test_player(2); rival text:=public.test_player(7);
  moves10 text[]:=array['e2e4','e7e5','g1f3','b8c6','f1b5','a7a6','b5a4','g8f6','e1g1','f8e7'];
  mate4 text[]:=array['f2f3','e7e5','g2g4','d8h4'];
begin
  update academy.games set result='1-0',moves=moves10,stamp=clock_timestamp() where id=md5('ongoing')::uuid;
  insert into academy.games(w,b,kind,result,reason,moves,stamp)
    values(two,rival,'queue','1-0','Time',moves10,now()-interval '1 hour');
  insert into academy.games(w,b,kind,result,reason,moves) values
    (two,rival,'friend','1-0','Time',moves10),(two,rival,'rematch','1-0','Time',moves10),
    (two,rival,'queue',null,null,moves10),(two,rival,'queue','cancelled','Cancelled',moves10),
    (two,rival,'queue','0-1','Resignation',moves10[1:9]),(two,rival,'queue','0-1','Checkmate',moves10[1:2]),
    (two,referrer,'queue','1-0','Time',moves10),(two,two,'queue','1-0','Time',moves10),
    (two,'bot','queue','1-0','Time',moves10),(two,public.test_player(8),'queue','1-0','Time',moves10),
    (two,public.test_player(12),'queue','1-0','Time',moves10);
  assert academy.referral_count115(referrer)=0,'Ineligible game credited';
  insert into academy.games(w,b,kind,result,reason,moves) values(two,rival,'queue','0-1','Checkmate',mate4);
  assert academy.referral_count115(referrer)=1;
  insert into academy.games(w,b,kind,result,reason,moves) values
    (rival,two,'queue','1-0','Time',moves10),(rival,public.test_player(3),'queue','1/2-1/2','Agreement',moves10),
    (public.test_player(4),rival,'queue','1-0','Time',moves10);
  assert academy.referral_count115(referrer)=3;
  assert academy.referral_count115(public.test_player(1))=0;
  assert (select count(*) from academy.connections)=1,'Referral unexpectedly followed a player';
end $$;
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.test_identity(0);
  x:=public.academy_referral115('status');
  assert x->>'qualified'='3' and x->>'pending'='0' and not(x ?| array['players','users','invitees']),x;
  perform public.test_identity(2);
  assert public.academy_referral115('status')->>'credited'='true';
end $$;
reset role;
delete from academy.players where id=public.test_player(0);
set local role authenticated;
do $$ begin
  perform public.test_identity(2);
  assert public.academy_referral115('claim','{"code":"ABC000000002"}')->>'error'='unavailable';
end $$;
rollback;
