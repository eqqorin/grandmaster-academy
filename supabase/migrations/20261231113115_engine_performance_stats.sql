begin;
create table academy.engine_bot_results (
  event_id bytea primary key,
  engine_version text not null check (engine_version ~ '^gma-engine-v[0-9]{1,2}[.][0-9]{1,2}(-nnue|-smp-tb)?$'),
  bot_persona text not null check (bot_persona in
    ('Academy Guide','Tactical Challenger','Positional Strategist','Endgame Professor','GM Boss')),
  opponent_band integer not null check (opponent_band between 100 and 4000 and opponent_band%100=0),
  outcome smallint not null check (outcome in (-1,0,1)),
  scored_moves integer not null check (scored_moves between 0 and 600),
  loss_cp integer not null check (loss_cp between 0 and 40000*scored_moves),
  recorded_at timestamptz not null default now()
);
alter table academy.engine_bot_results enable row level security;
revoke all on academy.engine_bot_results from public, anon, authenticated;
-- Hash the saved game key for idempotency. No student identifier is copied. The student's rating comes only
-- from the authenticated Academy profile, rounded down to a 100-point band.
create function gma_access.engine_bot_result(
 p_event uuid,p_version text,p_persona text,p_result text,p_bot_color text,p_loss integer,p_moves integer
) returns void language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid(); band integer;
begin
  if actor is null or not coalesce(gma_access.valid_user(),false) then raise insufficient_privilege; end if;
  if not coalesce(academy.consume('gma-game:'||actor::text,8,interval '1 minute'),false) then return; end if;
  if p_bot_color is null or p_bot_color not in ('w','b') or p_result is null
     or p_result not in ('1-0','0-1','1/2-1/2') then raise invalid_parameter_value; end if;
  -- Match the M7 archive record before counting it. A student cannot report
  -- someone else's game or change its color, persona or result.
  if not exists (
    select from academy.games g
    where g.id=p_event and g.kind='bot' and not g.rated and g.result=p_result
      and (case when p_bot_color='w' then g.b else g.w end)='u:'||actor::text
      and (case when p_bot_color='w' then g.w else g.b end)='bot:'||(case p_persona
        when 'Academy Guide' then 'guide' when 'Tactical Challenger' then 'tactical'
        when 'Positional Strategist' then 'positional' when 'Endgame Professor' then 'professor'
        when 'GM Boss' then 'boss' end)
      and p_moves<=((cardinality(g.moves)+case when p_bot_color='w' then 1 else 0 end)/2)
  ) then raise insufficient_privilege; end if;
  select floor(rating/100.0)::int*100 into band from academy.players
    where id='u:'||actor::text and rating between 100 and 4000;
  if band is null then return; end if;
  insert into academy.engine_bot_results(event_id,engine_version,bot_persona,opponent_band,outcome,loss_cp,scored_moves)
    values(sha256(uuid_send(p_event)),p_version,p_persona,band,case when p_result='1/2-1/2' then 0
      when (p_result='1-0')=(p_bot_color='w') then 1 else -1 end,p_loss,p_moves)
    on conflict (event_id) do nothing;
end $$;
create function public.engine_bot_result(
 p_event uuid,p_version text,p_persona text,p_result text,p_bot_color text,p_loss integer,p_moves integer
) returns void language sql security invoker set search_path='' as $$
  select gma_access.engine_bot_result($1,$2,$3,$4,$5,$6,$7)
$$;

-- Move-weighted ACPL. A Jeffreys half-point on each side keeps the
-- performance estimate finite for undefeated and winless samples.
create view academy.engine_performance_stats with (security_invoker=true) as
with grouped as (
  select engine_version,bot_persona,(opponent_band/200)*200 as tier,
    count(*) games,count(*) filter(where outcome=1) wins,
    count(*) filter(where outcome=0) draws,count(*) filter(where outcome=-1) losses,
    avg(least(4000,opponent_band+49.5)) as opposition,
    sum(scored_moves) scored_moves,sum(loss_cp) cp
  from academy.engine_bot_results
  group by 1,2,3
)
select engine_version,bot_persona,greatest(100,tier) as tier_min,least(4000,tier+199) as tier_max,
  games,wins,draws,losses,round(wins::numeric/games,5) win_rate,
  round(draws::numeric/games,5) draw_rate,round(losses::numeric/games,5) loss_rate,
  scored_moves,round(cp::numeric/nullif(scored_moves,0),1) acpl,
  round(opposition+400*log((wins+draws*0.5+0.5)/(losses+draws*0.5+0.5)))::int estimated_elo
from grouped;
revoke all on academy.engine_performance_stats from public,anon,authenticated;

create function gma_access.admin_engine_stats() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not coalesce(gma_access.valid_user() and gma_access.record_admin(),false)
    then raise insufficient_privilege; end if;
  return coalesce((select jsonb_agg(s order by s.engine_version desc,s.bot_persona,s.tier_min)
    from academy.engine_performance_stats s),'[]'::jsonb);
end $$;
create function public.admin_engine_stats() returns jsonb
language sql stable security invoker set search_path='' as $$
  select gma_access.admin_engine_stats()
$$;
revoke all on function gma_access.engine_bot_result(uuid,text,text,text,text,int,int),
 public.engine_bot_result(uuid,text,text,text,text,int,int),
 gma_access.admin_engine_stats(), public.admin_engine_stats() from public,anon,authenticated;
grant execute on function gma_access.engine_bot_result(uuid,text,text,text,text,int,int),
 public.engine_bot_result(uuid,text,text,text,text,int,int),
 gma_access.admin_engine_stats(), public.admin_engine_stats() to authenticated;
commit;
