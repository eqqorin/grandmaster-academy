-- Weekly 5+3 club cup. Apply in a transaction after league265.
-- Score completed games on demand. No writes to match or rating tables.
create table gma_next.cup348 (
  week date not null, player uuid references auth.users(id) on delete cascade,
  joined timestamptz not null default statement_timestamp(),
  listed boolean not null default true,
  alias text not null default ('Knight ' || upper(left(replace(gen_random_uuid()::text,'-',''),12))),
  primary key(week,player), unique(week,alias)
);
alter table gma_next.cup348 enable row level security;
revoke all on gma_next.cup348 from public,anon,authenticated,service_role;

create function public.academy_cup348(op text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  wk date:=date_trunc('week',statement_timestamp() at time zone 'UTC')::date;
  eligible boolean;
  entry gma_next.cup348;
  board jsonb;
  mine jsonb;
begin
  if me is null or gma_access.valid_user() is not true or args->>'owner' is distinct from me::text
    then raise exception 'Sign in again'; end if;
  if op is null or op not in ('read','join','withdraw') or
     (op<>'read' and args->>'week' is distinct from wk::text)
    then raise exception 'Refresh this week'; end if;
  eligible:=coalesce(gma_next.adult265(me),false);
  if op='join' then
    if not eligible then raise exception 'Not eligible'; end if;
    if exists(select from academy.games where result is null and seconds<86400 and 'u:'||me::text in (w,b))
      then raise exception 'Leave the queue or finish your game first'; end if;
    insert into gma_next.cup348(week,player) values(wk,me)
      on conflict(week,player) do update set listed=true;
  elsif op='withdraw' then
    update gma_next.cup348 set listed=false where week=wk and player=me;
  end if;
  select * into entry from gma_next.cup348 where week=wk and player=me;
  -- First completed game per opponent each UTC day, then first ten per week.
  -- A withdrawal hides the player's place without rewriting opponents' scores.
  with entrants as materialized (
    select player,alias,joined,'u:'||player::text seat from gma_next.cup348
    where week=wk and listed and gma_next.adult265(player)
  ), results as (
    select g.id,g.stamp,e.player,e.alias,
      case when g.result='1/2-1/2' then 1 when
        (g.result='1-0')=(g.w=e.seat) then 2 else 0 end points,
      row_number() over(partition by e.player,least(g.w,g.b),greatest(g.w,g.b),
        (g.stamp at time zone 'UTC')::date order by g.stamp,g.id) meeting
    from academy.games g
    cross join lateral (values (g.w),(g.b)) seats(seat)
    join entrants e on e.seat=seats.seat and g.stamp>=e.joined
    where g.stamp >= (wk::timestamp at time zone 'UTC') and g.stamp<=statement_timestamp()
      and g.kind='queue' and g.rated and g.seconds=300 and g.inc=3
      and g.result in ('1-0','0-1','1/2-1/2') and g.w<>g.b
      and g.w like 'u:%' and g.b like 'u:%'
  ), scores as (
    select player,alias,points,row_number() over(partition by player order by stamp,id) game_no
    from results where meeting=1
  ), ranked as (
    select player,alias,sum(points) points,count(*) games,rank() over(order by sum(points) desc) place
    from scores where game_no<=10 group by player,alias
  ), visible as (
    select player, jsonb_build_object('alias',alias,'points',points,'games',games,'rank',place) item,
      row_number() over(order by place,alias) ordinal from ranked
  )
  select coalesce(jsonb_agg(item order by ordinal) filter(where ordinal<=25),'[]'::jsonb),
    (select item from visible where player=me) into board,mine from visible;
  return jsonb_build_object('week',wk,'ends',(wk+7)::timestamp at time zone 'UTC',
    'eligible',eligible,'joined',eligible and coalesce(entry.listed,false),'alias',entry.alias,'mine',mine,'leaders',board);
end $$;
revoke all on function public.academy_cup348(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.academy_cup348(text,jsonb) to authenticated;
