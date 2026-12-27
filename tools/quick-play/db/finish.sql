-- Apply after setup.sql or on the original Quick Play staging schema.
-- A single transaction closes the game, scores both seats and returns both receipts.
begin;
create or replace function gma_quick.finish_match(match_id uuid, white uuid, black uuid, final_game jsonb)
returns setof jsonb
language plpgsql security invoker
set search_path = pg_catalog
as $$
declare
  current_game jsonb;
  pace text := final_game->>'clock';
  outcome text := final_game->>'result';
  ended_at bigint := (final_game->>'since')::bigint;
  player gma_quick.guests%rowtype;
  ratings_before jsonb;
  player_side text;
  rating integer;
  opponent integer;
  score double precision;
  delta integer;
  record_json jsonb;
begin
  delete from gma_quick.active
    where game_id=match_id and white_id=white and black_id=black
    returning game into current_game;
  if not found then
    -- An identical retry can follow an interrupted response. Never double-score.
    if (select count(*) from gma_quick.history
          where guest_id in (white,black) and game_id=match_id
            and entry->'moves'=final_game->'moves' and entry->>'result'=outcome
            and entry->>'reason'=final_game->>'reason' and entry->>'clock'=pace)<>2 then
       raise exception 'Missing game or conflicting completion';
    end if;
  else
    if (final_game->>'id')::uuid is distinct from match_id or current_game->>'clock' is distinct from pace
       or outcome is null or outcome not in ('w','b','draw')
       or (current_game->'moves' is distinct from final_game->'moves'
           and current_game->'moves' is distinct from ((final_game->'moves') - (-1))) then
      raise exception 'Invalid final checkpoint';
    end if;
    -- Lock in UUID order and use both pre-game ratings for both calculations.
    perform 1 from gma_quick.guests where id in (white,black) order by id for update;
    select jsonb_object_agg(id::text,(ratings->>pace)::integer) into ratings_before
      from gma_quick.guests where id in (white,black);
    for player in select * from gma_quick.guests where id in (white,black) loop
      player_side := case when player.id=white then 'w' else 'b' end;
      rating := (ratings_before->>(player.id::text))::integer;
      opponent := (ratings_before->>((case when player.id=white then black else white end)::text))::integer;
      score := case when outcome='draw' then 0.5 when outcome=player_side then 1 else 0 end;
      delta := greatest(100-rating, floor(0.5+24*(score-1/(1+power(10::double precision,(opponent-rating)/400.0))))::integer);
      if score=1 and not ('Quick Play win'=any(player.medals)) then
        player.medals:=array_append(player.medals,'Quick Play win');
      end if;
      if score=1 and final_game->>'reason'='Checkmate' and not ('Live checkmate'=any(player.medals)) then
        player.medals:=array_append(player.medals,'Live checkmate');
      end if;
      if player.games+1>=10 and not ('Ten games'=any(player.medals)) then
        player.medals:=array_append(player.medals,'Ten games');
      end if;
      record_json:=jsonb_build_object('id',match_id,'clock',pace,'moves',final_game->'moves',
        'side',player_side,'result',outcome,'ended',ended_at,'reason',final_game->>'reason','change',delta);
      insert into gma_quick.history(guest_id,game_id,ended,entry) values(player.id,match_id,ended_at,record_json);
      update gma_quick.guests set games=games+1,
        ratings=jsonb_set(ratings,array[pace],to_jsonb(rating+delta)),
        medals=player.medals,expires=greatest(expires,now()+interval '1 day')
        where id=player.id;
    end loop;
  end if;
  return query
    select jsonb_build_object('id',g.id,'ratings',g.ratings,'medals',g.medals,'total',g.games,'history',
      (select jsonb_agg(h.entry order by h.ended desc,h.game_id) from (
        select entry,ended,game_id from gma_quick.history where guest_id=g.id order by ended desc,game_id limit 30
      ) h)) from gma_quick.guests g where g.id in (white,black) and g.owner_id is null;
end $$;
revoke all on function gma_quick.finish_match(uuid,uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function gma_quick.finish_match(uuid,uuid,uuid,jsonb) to gma_quick_service;
commit;
