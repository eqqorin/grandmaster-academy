-- In the isolated learning244.sql fixture, after progress263.sql.
savepoint test_retention265;
create schema if not exists academy_beta;
create table if not exists academy_beta.applications(applicant uuid primary key);
\ir ../database/retention265.sql
insert into academy_beta.applications(applicant) values(md5('5')::uuid);
insert into gm.activity246(owner,kind,event_key,body) values(md5('3')::uuid,'review','retention265','{}');
create function public.r265(n int,op text,arg jsonb default '{}') returns jsonb language sql as $$
 select public.academy_retention265(op,arg||jsonb_build_object('owner',md5(n::text)::uuid))
$$;
set local role authenticated;
do $$
declare r jsonb;
begin
 assert not has_function_privilege('anon','public.academy_retention265(text,jsonb)','execute');
 assert not has_schema_privilege('authenticated','gma_next','usage');
 perform login244(1);
 assert public.r265(1,'assign','{"analytics":true}')->>'state'='inactive';
 assert public.r265(1,'stats')#>>'{runs,0,arms,A,assigned}' is null;
 perform login244(1,'aal1');
 begin perform public.r265(1,'stats');raise exception 'Expected MFA';exception when insufficient_privilege then null;end;
 perform login244(5);
 assert public.r265(5,'assign','{"analytics":true}')->>'state'='inactive';
 perform login244(3);
 assert public.r265(3,'assign','{"analytics":true}')->>'test'='practice';
 perform login244(4);
 assert public.r265(4,'assign')->>'state'='disabled';
 r:=public.r265(4,'assign','{"analytics":true}');
 assert r->>'test'='review';
 assert r=public.r265(4,'assign','{"analytics":true,"arm":"B","test":"practice"}');
 begin perform public.r265(4,'stop','{"test":"review"}');raise exception 'Expected staff';exception when insufficient_privilege then null;end;
 assert public.r265(4,'leave')->>'state'='off';
 perform public.r265(4,'leave');
 assert public.r265(4,'resume','{"analytics":true}')->>'state'='off';
end $$;
reset role;
do $$ begin
 assert not exists(select from gma_next.retention_people265 where pupil=md5('4')::uuid);
 assert (select sum(n) from gma_next.retention_removed265)=1;
end $$;
create temp table ret_fixtures as
 select i,gen_random_uuid() pupil,case when i%2=0 then 'A' else 'B' end arm
 from generate_series(1,24) i;
insert into auth.users(id,email_confirmed_at) select pupil,now() from ret_fixtures;
insert into gma_next.retention_people265(pupil,test,arm,assigned)
 select pupil,'review',arm,now()-(case when i<=20 then 8 when i<=22 then 7 else 1 end)*interval '1 day'
 from ret_fixtures;
insert into gma_stats.fact(uid,ts,kind,segment)
 select pupil,now()-interval '1 day','lesson','organic' from ret_fixtures where i<=5;
insert into gma_stats.fact(uid,ts,kind,segment)
 select pupil,now()-interval '1 day','review','organic' from ret_fixtures where i<=2;
insert into gma_stats.fact(uid,ts,kind,segment)
 select pupil,now()-interval '7 days','drill','organic' from ret_fixtures where i<=8;
insert into gma_stats.fact(uid,ts,kind,segment)
 select pupil,now()-interval '1 day','review','beta' from ret_fixtures where i=9;
set local role authenticated;
do $$
declare score jsonb;
begin
 perform login244(1);
 select x->'arms' into strict score from jsonb_array_elements(public.r265(1,'stats')->'runs') x where x->>'test'='review';
 assert score @> '{"A":{"n1":11,"y1":4,"n7":10,"y7":2},"B":{"n1":11,"y1":4,"n7":10,"y7":3}}'::jsonb;
 assert score::text not like '%pupil%';
 perform public.r265(1,'stop','{"test":"review"}');
 perform login244(6);
 assert public.r265(6,'assign','{"analytics":true}')->>'state'='inactive';
 perform login244(3);
 assert public.r265(3,'assign','{"analytics":true}')->>'state'='active';
end $$;
reset role;
rollback to savepoint test_retention265;
release savepoint test_retention265;
