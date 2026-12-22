-- Keep session eligibility, scoring and answer disclosure inside the original
-- scorer. Add only this player's times and the size of the ranked field.
create function academy_shorts.sprint124(op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  data jsonb:=academy_shorts.play(op,payload);
  d date:=(data->>'day')::date;
  next_day timestamptz:=(d+1)::timestamp at time zone 'America/Los_Angeles';
  best int;
  prior int;
  population bigint;
begin
  if not (data->>'owner')::boolean then
    select min(ms),min(ms) filter(where day<d) into best,prior
      from academy_shorts.runs where uid=auth.uid() and day<=d and ms is not null;
    -- The public list is truncated at 25. Count *all* ranked players for
    -- the logged-in solver, using the same eligibility as the leaderboard.
    if data->'leaders' @> '[{"mine":true}]' then
      select count(distinct r.uid) into population
        from academy_shorts.runs r join academy.players p on p.id='u:'||r.uid::text
        where r.day=d and r.ms is not null;
    end if;
  end if;
  return data||jsonb_strip_nulls(jsonb_build_object(
    'bestMs',best,'priorMs',prior,'ranked',population,
    'resetsIn',case when not (data->>'previous')::boolean
      then greatest(0,ceil(extract(epoch from next_day-clock_timestamp())*1000)::int) end
  ));
end $$;
revoke all on function academy_shorts.sprint124(text,jsonb) from public,anon;
grant execute on function academy_shorts.sprint124(text,jsonb) to authenticated;

create or replace function public.youtube106(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select academy_shorts.sprint124(op,payload) $$;
revoke all on function public.youtube106(text,jsonb) from public,anon;
grant execute on function public.youtube106(text,jsonb) to authenticated;
