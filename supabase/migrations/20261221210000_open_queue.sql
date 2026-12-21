-- Both callers own advisory lock 918251. Only a waiting public queue seat
-- can be selected. Keep private invitations, live games and results intact.
create function academy.queue_choice94(
  seeker text, secs integer, bonus integer, wants_rated boolean, search_id uuid
) returns academy.games language plpgsql security invoker set search_path='' as $$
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
end $$;
revoke all on function academy.queue_choice94(text,integer,integer,boolean,uuid)
  from public,anon,authenticated,service_role;

-- Keep the deployed authentication, timekeeping, game history and streaming
-- checks. Refuse to migrate if the previous queue blocks have drifted.
do $upgrade$
declare
  src text;
  start_at int;
  stop_at int;
begin
  src:=pg_get_functiondef('public.academy_play(text,text,jsonb)'::regprocedure);
  start_at:=strpos(src,$m$if not ranked then
       select a.* into g from academy.games a$m$);
  stop_at:=strpos(src,$m$elsif op='join' then
     select * into g from academy.games where id=target$m$);
  if start_at=0 or stop_at<=start_at or
    strpos(substring(src from start_at for stop_at-start_at),'<=200+5*extract')=0 then
    raise exception 'Review changed initial queue before migration';
  end if;
  execute overlay(src placing $m$g:=academy.queue_choice94(actor,secs,bonus,ranked,null);
   $m$ from start_at for stop_at-start_at);

  src:=pg_get_functiondef('public.academy_match85(text,uuid,text)'::regprocedure);
  start_at:=strpos(src,$m$and rated and seconds<86400 and result is null and b is null and reserved is null$m$);
  stop_at:=strpos(src,$m$mine.result:='cancelled';mine.reason:='Paired';$m$);
  if start_at=0 or stop_at<=start_at or
    strpos(substring(src from start_at for stop_at-start_at),'<=200+5*extract')=0 then
    raise exception 'Review changed waiting queue before migration';
  end if;
  execute overlay(src placing $m$and seconds<86400 and result is null and b is null and reserved is null
      and stamp>clock_timestamp()-interval '2 minutes' for update;
    if not found then return '{}'::jsonb;end if;
    candidate:=academy.queue_choice94(actor,mine.seconds,mine.inc,mine.rated,mine.id);
    if candidate.id is null then return '{}'::jsonb;end if;
    $m$ from start_at for stop_at-start_at);
end $upgrade$;
revoke all on function public.academy_play(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_play(text,text,jsonb) to service_role;
revoke all on function public.academy_match85(text,uuid,text) from public,anon;
grant execute on function public.academy_match85(text,uuid,text) to authenticated;
