-- Fixed, read-only aggregates from completed public rated matches. No new
-- stores, tracking, raw game data, account identifiers or caller-supplied filters.
create function academy.peers142()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  caller uuid := auth.uid();
  actor text := 'u:' || caller::text;
  allowed jsonb;
  rows142 jsonb;
begin
  if caller is null then return '{"error":"auth"}'; end if;
  allowed := academy.study140_api('info','{}'::jsonb);
  if allowed ? 'error' then return '{"error":"auth"}'; end if;
  if (allowed->>'active')::boolean then return '{"error":"active"}'; end if;
  with mine as materialized (
    select pool, rating, floor(rating::numeric/400)::int*400 lo
    from academy.clock_ratings where player=actor
  ), appearances as (
    select seat.player, academy.clock_pool(g.seconds,g.inc) pool,
      case when g.result=seat.win then 100 when g.result='1/2-1/2' then 50 else 0 end points,
      case when g.result='1/2-1/2' then 100 else 0 end drawn,
      case when g.result=seat.loss and g.reason='Checkmate' then 100 else 0 end mated,
      (cardinality(g.moves)+1)/2 turns
    from academy.games g
    cross join lateral (values (g.w,'1-0','0-1'), (g.b,'0-1','1-0')) seat(player,win,loss)
    where g.kind='queue' and g.rated and g.result in ('1-0','0-1','1/2-1/2')
      and g.stamp >= now()-interval '90 days' and g.stamp<=now()
      and g.w like 'u:%' and g.b like 'u:%'
  ), per_player as materialized (
    select a.pool,a.player,count(*) n,avg(a.points) score,avg(a.drawn) draws,
      avg(a.mated) mated,avg(a.turns) turns
    from appearances a join mine m on m.pool=a.pool
      join academy.clock_ratings cr on cr.player=a.player and cr.pool=a.pool
    where cr.rating>=m.lo and cr.rating<m.lo+400
    group by a.pool,a.player
  ), peers as (
    select p.pool, jsonb_build_object('players',count(*),
      'score',round(avg(p.score),1),'draws',round(avg(p.draws),1),
      'mated',round(avg(p.mated),1),'turns',round(avg(p.turns),1)) stats
    from per_player p join auth.users u on p.player='u:'||u.id::text
      join academy.players a on a.id=p.player
    where p.player<>actor and p.n>=3 and a.handle is not null
      and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
    group by p.pool having count(*)>=5
  )
  select jsonb_agg(jsonb_build_object(
    'pool',m.pool,'rating',m.rating,'low',m.lo,'high',m.lo+399,
    'me',jsonb_build_object('games',coalesce(s.n,0),'score',round(s.score,1),
      'draws',round(s.draws,1),'mated',round(s.mated,1),'turns',round(s.turns,1)),
    'peers',p.stats) order by m.pool)
  into rows142
  from mine m
  left join per_player s on s.player=actor and m.pool=s.pool
  left join peers p on p.pool=m.pool;
  return jsonb_build_object('clocks',coalesce(rows142,'[]'::jsonb));
end $$;
revoke all on function academy.peers142() from public,anon,authenticated;
grant execute on function academy.peers142() to authenticated;

create function public.academy_peers142()
returns jsonb language sql stable security invoker set search_path='' as $$
  select academy.peers142()
$$;
revoke all on function public.academy_peers142() from public,anon,authenticated;
grant execute on function public.academy_peers142() to authenticated;
notify pgrst,'reload schema';
