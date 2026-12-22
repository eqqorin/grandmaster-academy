\ir ../supabase/migrations/202612210025_ghost124.sql
savepoint archive_fixture;
insert into academy_shorts.posts(day,slot,puzzle,fen,line)
select (now() at time zone 'America/Los_Angeles')::date-n,1,'b','second','{c2c3}' from generate_series(0,1) n;
insert into academy_shorts.runs(day,slot,uid,started,ms)
select (now() at time zone 'America/Los_Angeles')::date-n,1,md5('player1')::uuid,now(),1300 from generate_series(0,1) n;
set local role authenticated;
do $$
declare x jsonb;
begin
 assert not has_function_privilege('anon','public.academy_ghost124()','execute');
 perform public.test_identity(2);
 assert public.academy_ghost124()='{}'::jsonb;
 x:=public.youtube106('start',jsonb_build_object('slot',1,'day',public.youtube106('list')->>'day'));
 assert public.academy_ghost124()='{}'::jsonb;
 perform public.youtube106('move',jsonb_build_object('slot',1,'day',x->>'day','ply',0,'uci','a2a3'));
 assert public.academy_ghost124() @> '{"ms":1300,"personal":false,"line":["c2c3"]}';
 assert not public.academy_ghost124() ?| array['uid','handle','id'];
 assert public.youtube106('list')#>>'{cards,0,state}'='missed';
 perform public.test_identity(1);
 assert public.academy_ghost124() @> '{"ms":1300,"personal":true}';
end $$;
rollback to archive_fixture;
