begin;
create schema academy;
create table academy.clock_ratings(player text,pool text,rating integer,played int default 0,primary key(player,pool));
create table academy.games(id uuid primary key,w text,b text,seconds int,inc int,rated boolean,result text,moves text[],delta int);
CREATE OR REPLACE FUNCTION academy.clock_pool(secs integer, bonus integer)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select case when secs>=86400 then 'Daily' when secs+40*bonus<180 then 'Bullet'
 when secs+40*bonus<600 then 'Blitz' when secs+40*bonus<1800 then 'Rapid' else 'Classical' end
$function$
;
-- Install the real queue definition so the migration tests its exact amendment.
CREATE OR REPLACE FUNCTION academy.queue_choice94(seeker text, secs integer, bonus integer, wants_rated boolean, search_id uuid)
 RETURNS academy.games
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  candidate academy.games;
  winner uuid;
  gap integer;
  live_clock boolean := secs < 86400;
  cutoff timestamptz := clock_timestamp();
begin
  select g.id, abs(a.rating-b.rating) into winner,gap
    from academy.games g
    join academy.clock_ratings a on a.player=g.w and a.pool=academy.clock_pool(secs,bonus)
    join academy.clock_ratings b on b.player=seeker and b.pool=a.pool
    join auth.users u on g.w='u:'||u.id::text
    where g.w<>seeker and g.kind='queue' and g.b is null and g.reserved is null
      and g.result is null and g.seconds=secs and g.inc=bonus
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and g.stamp>cutoff-case when live_clock then interval '2 minutes' else interval '7 days' end
      and (search_id is null or (g.stamp,g.id)<(
        select s.stamp,s.id from academy.games s where s.id=search_id and s.w=seeker))
      and (
        -- Daily games may have no client left open to re-check the queue.
        (not live_clock and g.rated=wants_rated) or
        (live_clock and (
          (g.rated=wants_rated and (not wants_rated or abs(a.rating-b.rating)<=200))
          or g.stamp<=cutoff-interval '12 seconds'
        ))
      )
    order by abs(a.rating-b.rating), (g.rated=wants_rated) desc, g.stamp,g.id
    limit 1 for update of g;
  if not found then return null; end if;

  -- A wide gap or one casual request protects BOTH ratings. save_game
  -- preserves the stored rated flag. Update it before the one seat transition,
  -- under the same row lock and in the same transaction as the caller.
  if not wants_rated or gap>400 then
    update academy.games set rated=false where id=winner and rated;
  end if;
  select * into strict candidate from academy.games where id=winner;
  return candidate;
end $function$
;
insert into academy.clock_ratings(player,pool,rating) values('u:00000000-0000-4000-8000-000000000001','Blitz',1320);
insert into academy.games values(gen_random_uuid(),'legacy','old',300,0,true,'1-0',array['e2e4'],13);
create temp table original as select * from academy.games;
\i supabase/migrations/20261225160000_arena299.sql
insert into academy.clock_ratings(player,pool,rating) values('u:00000000-0000-4000-8000-000000000002','Blitz',1320);
do $$
declare a text:='u:00000000-0000-4000-8000-000000000001'; b text:='u:00000000-0000-4000-8000-000000000002'; id1 uuid:=gen_random_uuid(); sample record;
begin
 assert not exists(table original except table academy.games);
 assert not exists(select from academy.skill_events299);
 assert (select count(*) from academy.skill299)=2;
 select * into sample from academy.period299(1500,200,0.06,array[1400,1550,1700],array[30,100,300],array[1,0,0]);
 assert abs(sample.r-1464.06)<.01 and abs(sample.rd-151.52)<.01 and abs(sample.sigma-.059996)<.000001;
 insert into academy.games values(id1,a,b,300,0,true,null,array['e2e4'],0);
 update academy.games set result='1-0' where id=id1;
 update academy.games set result='1-0' where id=id1;
 insert into academy.games values(gen_random_uuid(),a,b,300,0,false,null,'{}',0);
 update academy.games set result='0-1' where not rated;
 insert into academy.games values(gen_random_uuid(),a,b,300,0,true,null,'{}',0);
 update academy.games set result='cancelled' where result is null;
 assert (select count(*) from academy.skill_events299)=2;
 assert (select min(rating)=1320 and max(rating)=1320 from academy.clock_ratings);
 assert (select abs(sum(r)-2640)<0.00001 from academy.skill299);
 assert (select r>1320 and games=1 from academy.skill299 where player=a);
 assert (select r<1320 and games=1 from academy.skill299 where player=b);
 assert public.academy_skill299(id1) is null;
 perform set_config('request.jwt.claim.sub',substr(a,3),true);
 assert (public.academy_skill299(id1)->>'change')::integer>0;
 assert not has_function_privilege('anon','public.academy_skill299(uuid)','EXECUTE');
 assert not has_table_privilege('authenticated','academy.skill299','SELECT');
 assert not has_table_privilege('authenticated','academy.skill_events299','UPDATE');
end $$;
alter table auth.users add column email_confirmed_at timestamptz default now(), add column is_anonymous boolean default false;
alter table academy.games add column kind text,add column reserved text,add column stamp timestamptz default now();
do $$
declare a text:='u:00000000-0000-4000-8000-000000000001'; b text:='u:00000000-0000-4000-8000-000000000002'; token uuid:=gen_random_uuid(); found_game academy.games;
begin
 insert into academy.games(id,w,seconds,inc,rated,kind) values(token,a,300,0,true,'queue');
 update academy.clock_ratings set rating=1471 where player=b;
 found_game:=academy.queue_choice94(b,300,0,true,null);
 assert found_game.id is null;
 update academy.clock_ratings set rating=1470 where player=b;
 found_game:=academy.queue_choice94(b,300,0,true,null);
 assert found_game.id=token and found_game.rated;
 update academy.games set stamp=clock_timestamp()-interval '13 seconds' where id=token;
 update academy.clock_ratings set rating=1900 where player=b;
 found_game:=academy.queue_choice94(b,300,0,true,null);
 assert found_game.id=token and not found_game.rated;
end $$;
-- Exercise the additive migration against this isolated arena schema.
create function public.academy_watch(text,integer) returns jsonb language sql as $$
 select case when $1=repeat('a',64) then jsonb_build_object('games',jsonb_build_array(jsonb_build_object('key',$1)))
   else '{"games":[]}'::jsonb end
$$;
\i supabase/migrations/20261227030000_match336.sql
do $$
declare k text:=repeat('a',64); snapshot jsonb;
begin
 assert not has_table_privilege('authenticated','academy.audience336','SELECT');
 assert not has_function_privilege('anon','public.academy_spectate336(text)','execute');
 assert has_function_privilege('authenticated','public.academy_spectate336(text)','execute');
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 assert public.academy_spectate336(repeat('b',64)) = '{"games":[]}'::jsonb;
 assert not exists(table academy.audience336);
 assert public.academy_spectate336(k)->>'watching'='1';
 assert public.academy_spectate336(k)->>'watching'='1';
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 snapshot:=public.academy_spectate336(k);
 assert snapshot->>'watching'='2' and not (snapshot ? 'viewer');
 update academy.audience336 set seen=now()-interval '30 seconds' where viewer<>auth.uid();
 assert public.academy_spectate336(k)->>'watching'='1';
 assert (select count(*) from academy.audience336)=1;
 assert to_regclass('academy.match336_open') is not null;
end $$;
-- Verify the rollback statements against the same populated fixture.
\i database/match336-rollback.sql
do $$ begin
 assert not exists(table original except select id,w,b,seconds,inc,rated,result,moves,delta from academy.games);
end $$;
rollback;
