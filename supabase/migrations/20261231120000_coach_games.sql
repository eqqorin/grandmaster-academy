-- Unrated, client-reported practice only. Never open a live match or call
-- the rating, matchmaking, fair-play or push update paths for a bot.
begin;
alter table academy.games
  add column bot_persona text,
  add column bot_target_elo smallint,
  drop constraint games_kind_check,
  add constraint games_kind_check check (kind in ('friend','queue','rematch','bot')),
  add constraint games_coach_identity check (
    (kind <> 'bot' and bot_persona is null and bot_target_elo is null) or
    (kind = 'bot' and not rated and delta = 0 and result is not null
      and result in ('1-0','0-1','1/2-1/2') and reserved is null and b is not null
      and bot_persona is not null and bot_target_elo is not null
      and ((bot_persona in ('guide','tactical','positional','professor') and bot_target_elo between 600 and 2500)
        or (bot_persona = 'boss' and bot_target_elo = 2900))
      and ((w like 'u:%' and b = 'bot:' || bot_persona)
        or (b like 'u:%' and w = 'bot:' || bot_persona)))
  );
create index games_coach_owner on academy.games
  ((case when w like 'u:%' then w else b end),bot_persona,stamp desc) where kind='bot';

-- academy.games already has deny-all direct RLS. Keep existing grants and
-- policies. Only a signed-in member can write a completed personal record.
create function public.academy_save_coach_game(
  p_player uuid, p_game uuid, p_persona text, p_elo integer, p_side text,
  p_result text, p_moves text[], p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor text := 'u:' || auth.uid()::text;
  opponent text := 'bot:' || p_persona;
  saved uuid;
begin
  if auth.uid() is null or auth.uid() is distinct from p_player
     or public.academy_membership()->>'handle' is null then
    raise exception 'Sign in to record practice';
  end if;
  if not academy.consume('bot:'||actor, 15, interval '1 minute') then raise exception 'Please retry later'; end if;
  if p_game is null or p_side is null or p_side not in ('w','b')
     or p_reason is null or p_reason not in ('checkmate','draw','resignation')
     or p_result is null or p_result not in ('1-0','0-1','1/2-1/2')
     or (p_reason='draw') <> (p_result='1/2-1/2')
     or (p_reason='resignation' and (p_side='w')=(p_result='1-0'))
     or p_moves is null or cardinality(p_moves) not between 1 and 1024 or array_ndims(p_moves)<>1
     or exists (select 1 from unnest(p_moves) m where m is null or m !~ '^[a-h][1-8][a-h][1-8][qrbn]?$') then
    raise exception 'Invalid practice record';
  end if;
  -- The legacy archive requires a clock category. 600+0 is the casual
  -- archive bucket. No clock is running during an untimed coaching game.
  insert into academy.games (id,w,b,kind,rated,seconds,inc,moves,white_ms,black_ms,
                             result,reason,delta,bot_persona,bot_target_elo)
    values (p_game, case when p_side='w' then actor else opponent end,
      case when p_side='b' then actor else opponent end, 'bot',false,600,0,p_moves,0,0,
      p_result,p_reason,0,p_persona,p_elo)
    on conflict (id) do nothing returning id into saved;
  if saved is null and not exists (
    select 1 from academy.games where id=p_game and kind='bot' and bot_persona=p_persona
      and bot_target_elo=p_elo and (case when p_side='w' then w else b end)=actor
      and moves=p_moves and result=p_result and reason=p_reason
  ) then raise exception 'Practice save conflict'; end if;
  return p_game;
end $$;

create function public.academy_coach_record(p_player uuid,p_persona text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor text := 'u:' || auth.uid()::text;
  record_json jsonb;
begin
  if auth.uid() is null or auth.uid() is distinct from p_player then raise exception 'Sign in'; end if;
  with practice as (
    select stamp,id,bot_target_elo as elo,
      case when result='1/2-1/2' then 'D'
        when (result='1-0')=(w=actor) then 'W' else 'L' end as outcome
    from academy.games where kind='bot' and bot_persona=p_persona
      and (case when w like 'u:%' then w else b end)=actor
  )
  select jsonb_build_object('wins',count(*) filter(where outcome='W'),
      'draws',count(*) filter(where outcome='D'), 'losses',count(*) filter(where outcome='L'),
      'recent',coalesce((select jsonb_agg(to_jsonb(r) order by r.stamp desc,r.id desc)
        from (select stamp,id,elo,outcome from practice order by stamp desc,id desc limit 20) r),'[]'::jsonb))
    into record_json from practice;
  return record_json;
end $$;
revoke all on function public.academy_save_coach_game(uuid,uuid,text,integer,text,text,text[],text),
  public.academy_coach_record(uuid,text) from public,anon;
grant execute on function public.academy_save_coach_game(uuid,uuid,text,integer,text,text,text[],text),
  public.academy_coach_record(uuid,text) to authenticated;
commit;
