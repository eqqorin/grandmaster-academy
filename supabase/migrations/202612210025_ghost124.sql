-- A ghost is an anonymous, successful Sprint time. Offer only closed
-- puzzles or slots the caller has already finished. Never return a player ID.
create function academy_shorts.ghost124() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  board jsonb := academy_shorts.play('list','{}');
  d date := (board->>'day')::date;
  who uuid := auth.uid();
  result jsonb;
begin
  with eligible as (
    select p.* from academy_shorts.posts p
    where p.day between d-30 and d and not exists(
      select from academy_shorts.posts t
      where t.day=d and (t.puzzle=p.puzzle or t.fen=p.fen)
        and not (board->>'owner')::boolean
        and not exists (
          select from academy_shorts.runs a where a.day=d and a.slot=t.slot and a.uid=who
            and (a.ms is not null or a.failed or a.started+interval '30 seconds'<=now())
        )
    )
  )
  select jsonb_build_object('day',p.day,'slot',p.slot,'fen',p.fen,'line',p.line,
    'ms',r.ms,'personal',r.uid=who)
    into result from eligible p cross join lateral (
      select a.ms,a.uid from academy_shorts.runs a
      where a.day=p.day and a.slot=p.slot and a.ms is not null
      order by (a.uid=who), a.started desc limit 1
    ) r
    order by (r.uid=who),random() limit 1;
  return coalesce(result,'{}');
end $$;
revoke all on function academy_shorts.ghost124() from public,anon;
grant execute on function academy_shorts.ghost124() to authenticated;
create function public.academy_ghost124() returns jsonb
language sql security invoker set search_path='' as $$ select academy_shorts.ghost124() $$;
revoke all on function public.academy_ghost124() from public,anon;
grant execute on function public.academy_ghost124() to authenticated;
