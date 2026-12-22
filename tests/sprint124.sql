-- Included by youtube106.sql after installing the existing competitive scorer.
\ir ../supabase/migrations/202612210024_sprint124.sql
savepoint sprint124_fixture;
insert into auth.users (id,email_confirmed_at) select md5('spr'||i)::uuid,now() from generate_series(1,30) i;
insert into academy.players select 'u:'||md5('spr'||i)::uuid, 'Sprint'||i from generate_series(1,30) i;
insert into academy_shorts.posts(day,slot,puzzle,fen,line)
select (clock_timestamp() at time zone 'America/Los_Angeles')::date-n,1,'b','second','{c2c3}'
from generate_series(0,1) n;
insert into academy_shorts.runs(day,slot,uid,started,ms)
select (clock_timestamp() at time zone 'America/Los_Angeles')::date,1,md5('spr'||i)::uuid,now(),i+1000
from generate_series(1,30) i;
insert into academy_shorts.runs(day,slot,uid,started,ms) values
((clock_timestamp() at time zone 'America/Los_Angeles')::date,1,md5('player1')::uuid,now(),1600),
((clock_timestamp() at time zone 'America/Los_Angeles')::date-1,1,md5('player1')::uuid,now(),2100);
set local role authenticated;
do $$
declare data jsonb;
begin
  assert not has_function_privilege('anon','academy_shorts.sprint124(text,jsonb)','execute');
  perform public.test_identity(1);
  data:=public.youtube106('list','{"ranked":1,"bestMs":1}');
  assert data @> '{"bestMs":1600,"priorMs":2100,"ranked":31}';
  assert data#>'{leaders,25}' @> '{"mine":true,"place":31}';
  assert (data->>'resetsIn')::int between 0 and 90000000;
  data:=public.youtube106('yesterday');
  assert data @> '{"bestMs":2100,"ranked":1}' and not data ? 'resetsIn';
  perform public.test_identity(2);
  data:=public.youtube106('list');
  assert not data ?| array['bestMs','priorMs','ranked'];
  assert data#>'{cards,0,moves}' is null;
  data:=public.youtube106('start',jsonb_build_object('slot',1,'day',data->>'day'));
  assert data#>'{cards,0,moves}'='[]'::jsonb;
  perform public.test_identity(0);
  assert not public.youtube106('list') ?| array['bestMs','priorMs','ranked'];
end $$;
rollback to sprint124_fixture;
