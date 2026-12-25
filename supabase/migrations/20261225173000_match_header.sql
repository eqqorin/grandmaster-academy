create or replace function public.match_preview_mh(match_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  with odds as (
    select g.w='u:'||auth.uid()::text as white_side,
      1/(1+power(10::numeric,(b.rating-w.rating)/400.0)) as expected
    from academy.games g
    join academy.clock_ratings w on w.player=g.w and w.pool=academy.clock_pool(g.seconds,g.inc)
    join academy.clock_ratings b on b.player=g.b and b.pool=w.pool
    where g.id=match_id and g.rated and g.result is null
      and ('u:'||auth.uid()::text) in (g.w,g.b)
  )
  select jsonb_build_object(
    'win',case when white_side then round(32*(1-expected)) else -round(-32*expected) end,
    'draw',round(32*(0.5-expected))*case when white_side then 1 else -1 end,
    'loss',case when white_side then round(-32*expected) else -round(32*(1-expected)) end
  ) from odds
$$;
revoke all on function public.match_preview_mh(uuid) from public,anon,authenticated;
grant execute on function public.match_preview_mh(uuid) to authenticated;
