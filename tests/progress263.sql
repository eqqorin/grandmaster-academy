-- Included by learning244.sql in its rollback-only CI database. The fixture
-- predates clocks and Quick lessons, so supply only the columns used here.
create table academy.clock_ratings(player text,pool text,rating int,played int,primary key(player,pool));
create table gm.recall258(pupil uuid,card smallint,tries int,hits int,streak int,due timestamptz,answered timestamptz,primary key(pupil,card));
create schema gma_stats;
create table gma_stats.fact(uid uuid,ts timestamptz,kind text,segment text);
\ir ../database/progress263.sql

-- Account 1 already owns the sample review and one rated game.
insert into gma_access.roles values(md5('3')::uuid,'parent',true) on conflict do nothing;
insert into gma_access.links(id,adult,kind,pupil,adult_ok,pupil_ok) values
 (md5('coach263')::uuid,md5('2')::uuid,'coach',md5('1')::uuid,true,true),
 (md5('parent263')::uuid,md5('3')::uuid,'parent',md5('1')::uuid,true,false);
insert into academy.clock_ratings values('u:'||md5('1')::uuid,'rapid',1000,0);
update academy.clock_ratings set played=1,rating=1010;
update academy.clock_ratings set played=2,rating=1020;
create function public.reject263(family boolean,action text,p jsonb) returns boolean language plpgsql as $$
begin
 if family then perform public.academy_family263(action,p);
 else perform public.academy_progress263(action,p);end if;
 return false;
exception when others then return true;
end $$;
set local role authenticated;
do $$
declare
 p jsonb:=jsonb_build_object('owner',md5('1')::uuid);
 x jsonb:=p||'{"key":"review-1","skill":"finish.mate","ply":1,"side":"white","pgn":"1. e4 *","exclude":["fm1"]}'::jsonb;
 r jsonb;
begin
 assert not has_schema_privilege('authenticated','gma_next','usage');
 assert not has_function_privilege('anon','public.academy_progress263(text,jsonb)','execute');
 assert not has_function_privilege('anon','public.academy_family263(text,jsonb)','execute');
 assert not has_function_privilege('anon','public.academy_outcomes264()','execute');
 perform login244(2);
 assert reject263(false,'review',x);
 assert reject263(false,'review',x||jsonb_build_object('owner',md5('2')::uuid));
 perform login244(1,'aal1');
 assert public.academy_progress263('read',p)->>'enabled'='false';
 assert public.academy_progress263('xp',p||'{"enabled":true}')->>'enabled'='true';
 assert reject263(false,'review',x||'{"ply":99}');
 r:=public.academy_progress263('review',x);
 assert r#>>'{checks,0,family}'='fm2';
 assert public.academy_progress263('review',x||'{"key":"duplicate"}')#>>'{checks,0,key}'='review-1';
 assert reject263(false,'start',x||'{"family":"fm2"}');
 r:=public.academy_progress263('expose',p||'{"family":"fm2"}');
 assert r#>>'{checks,0,family}'='fm3';
 assert reject263(true,'read',p||jsonb_build_object('id',md5('parent263')::uuid));
end $$;
reset role;
update gma_next.transfer_checks set reviewed=now()-interval '3 days',opens=now()-interval '1 day',closes=now()+interval '4 days';
update gma_access.links set pupil_ok=true where id=md5('parent263')::uuid;
insert into gm.recall258 values(md5('1')::uuid,1,1,0,0,now()-interval '1 hour',now()-interval '1 day');
update gm.recall258 set tries=2,hits=1,due=now()+interval '2 days';
insert into gma_access.tasks(link,lesson,due) values(md5('coach263')::uuid,'castle',current_date+3);
set local role authenticated;
do $$
declare
 p jsonb:=jsonb_build_object('owner',md5('1')::uuid);
 c jsonb:=p||jsonb_build_object('id',md5('coach263')::uuid);
 a jsonb:=p||jsonb_build_object('id',md5('parent263')::uuid);
 x jsonb:=p||'{"key":"review-1","family":"fm3"}'::jsonb;
 y jsonb; r jsonb; g uuid; tid uuid;
begin
 perform login244(1);
 assert reject263(false,'result',x||'{"move":"f7g7"}');
 assert public.academy_progress263('start',x)->>'accepted'='true';
 assert public.academy_progress263('result',x||'{"move":"f7g7"}')#>>'{checks,0,outcome}'='clean';
 assert public.academy_progress263('result',x||'{"move":"g6f6"}')->>'accepted'='false';
 assert public.academy_progress263('read',p)->>'today'='15';
 perform public.academy_learning244('solve','{"lesson":"first-capture","move":"d2d5","answer":"No black piece can recapture"}');
 perform public.academy_learning244('solve','{"lesson":"first-capture","move":"d2d5","answer":"No black piece can recapture"}');
 assert public.academy_progress263('read',p)->>'today'='20';
 perform public.academy_records245('review','{"side":"white","moves":[{"uci":"d2d4","san":"d4"}],"pgn":"1. d4 *","summary":"Private analysis"}');
 r:=public.academy_progress263('review',p||'{"key":"test2","skill":"knight.fork","side":"white","pgn":"1. d4 *"}');
 assert jsonb_array_length(r->'checks')=2;
 g:=(r->>'game')::uuid;
 assert public.academy_family263('scope',a||'{"enabled":true}')->>'monthly'='true';
 assert reject263(true,'share',a||jsonb_build_object('game',g,'enabled',true));
 perform public.academy_family263('share',c||jsonb_build_object('game',g,'enabled',true));
 select (l#>>'{tasks,0,id}')::uuid into strict tid from jsonb_array_elements(public.academy_learning244()->'links') l where l->>'kind'='coach';
 r:=public.academy_family263('ack',c||jsonb_build_object('task',tid,'lesson','castle','due',current_date+3));
 assert r->'acks' ? tid::text;
 perform login244(3);
 y:=a||jsonb_build_object('owner',md5('3')::uuid,'game',g);
 r:=public.academy_family263('read',y);
 assert jsonb_array_length(r#>'{report,rates}')=2;
 assert r#>>'{report,current,clean}'='1';
 assert not (r ? 'games') and r::text not like '%Private analysis%';
 assert reject263(true,'game',y) and reject263(true,'scope',y||'{"enabled":true}');
 perform login244(2,'aal1');
 y:=c||jsonb_build_object('owner',md5('2')::uuid,'game',g);
 assert reject263(true,'read',y);
 perform login244(2);
 r:=public.academy_family263('read',y);
 assert not (r ? 'report') and jsonb_array_length(r->'games')=1;
 r:=public.academy_family263('game',y);
 assert r#>>'{moves,0}'='d2d4' and r::text not like '%Private analysis%';
 assert reject263(true,'game',y||jsonb_build_object('game',gen_random_uuid()));
 perform login244(1);
 perform public.academy_family263('share',c||jsonb_build_object('game',g,'enabled',false));
 perform public.academy_family263('scope',a||'{"enabled":false}');
 perform login244(2);
 assert reject263(true,'game',y);
 perform login244(3);
 assert not (public.academy_family263('read',a||jsonb_build_object('owner',md5('3')::uuid)) ? 'report');
end $$;
reset role;
update gma_next.transfer_checks set opens=now()-interval '1 day',closes=now()+interval '1 day' where ticket='test2';
select gma_next.award(md5('1')::uuid,'test-cap',5);
select gma_next.award(md5('1')::uuid,'test-over',5);
delete from gma_access.links where id=md5('coach263')::uuid;
set local role authenticated;
do $$
declare x jsonb:=jsonb_build_object('owner',md5('1')::uuid,'key','test2','family','kf1');
begin
 perform login244(1);
 perform public.academy_progress263('start',x);
 perform public.academy_progress263('hint',x);
 assert exists(select from jsonb_array_elements(public.academy_progress263('result',x||'{"move":"c5d7","hint":false}')->'checks') h
    where h->>'key'='test2' and h->>'outcome'='assisted');
 assert public.academy_progress263('read',x)->>'today'='25';
 -- An unsupported decision stays unsupported even if a later client
 -- reclassifies that saved game. No transfer card is consumed.
 perform public.academy_records245('review','{"side":"white","moves":[{"uci":"c2c4","san":"c4"}],"pgn":"1. c4 *","summary":"No topic"}');
 perform public.academy_progress263('review',x||'{"key":"other","skill":"unsupported","pgn":"1. c4 *","side":"white","analytics":true}');
 assert jsonb_array_length(public.academy_progress263('review',x||'{"key":"other","skill":"knight.fork","pgn":"1. c4 *","side":"white"}')->'checks')=2;
 perform login244(2);
 assert reject263(true,'read',jsonb_build_object('owner',md5('2')::uuid,'id',md5('coach263')::uuid));
 begin perform public.academy_outcomes264();raise exception 'Non-admin accepted';
 exception when insufficient_privilege then null;end;
 perform login244(1,'aal1');
 begin perform public.academy_outcomes264();raise exception 'Weak admin session accepted';
 exception when insufficient_privilege then null;end;
 perform login244(1);
 assert public.academy_outcomes264()->>'suppressed'='true';
 assert not (public.academy_outcomes264() ? 'reviewers');
end $$;
reset role;

-- Synthetic cohort. Two unsupported, two supply failures, four nonreturns,
-- one assisted and one missed, plus clean first attempts. Exclude a beta,
-- an unconsented learner, an unobserved review and an immature window.
create temp table sample264 as
 select n,gen_random_uuid() as pupil,gen_random_uuid() as game,
 now()-case when n=16 then interval '6 days' else interval '10 days' end as stamp
 from generate_series(1,16) n;
insert into auth.users(id,email_confirmed_at) select pupil,stamp from sample264;
insert into gm.profiles(user_id,handle) select pupil,'Outcome'||n from sample264;
insert into gm.games(id,user_id,match_key,side,mode,result,finished_at)
 select game,pupil,'review:sample'||n,'white','import','*',stamp from sample264;
insert into gma_stats.fact
 select pupil,stamp,'review',case when n=13 then 'beta' else 'organic' end from sample264 where n<>15;
insert into gma_next.review_registrations
 select pupil,game,stamp,n not in (11,12),true,n not in (11,12),n<>14 from sample264;
insert into gma_next.transfer_checks(pupil,ticket,game_id,skill,family,reviewed,opens,closes,started,hinted,outcome,correct,resolved)
 select pupil,'sample',game,'finish.mate','fm1',stamp,stamp+interval '48 hours',stamp+interval '168 hours',
 case when n<=4 then stamp+interval '48 hours' end,n=3,
 case when n<=2 then 'clean' when n=3 then 'assisted' when n=4 then 'miss' end,
 n<=3,case when n<=4 then stamp+interval '49 hours' end from sample264 where n<=8;
set local role authenticated;
do $$
declare score jsonb;
begin
 perform login244(1);
 score:=public.academy_outcomes264();
 assert score @> '{"suppressed":false,"reviewers":12,"covered":10,"eligible":10,"available":8,"attempted":4,"clean":2}'::jsonb;
 assert not (score ? 'pupil') and not (score ? 'game_id');
end $$;
reset role;
