-- A signal contains no position, player identity or credentials. Always read
-- positions through the verified account function, including after reconnect.
create or replace function academy.board280(player uuid, game_id uuid, previous uuid, ticket uuid, position_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_rev uuid; saved jsonb;
begin
 if player is null or player is distinct from auth.uid() or not coalesce(gma_access.valid_user(),false)
 then raise exception 'Account changed'; end if;
 if ticket is null then
   if game_id is not null and previous is not null and exists(
     select from academy.boards280 where owner=player and game=game_id and revision=previous)
   then return jsonb_build_array(jsonb_build_object('id',game_id,'rev',previous)); end if;
   select coalesce(jsonb_agg(jsonb_build_object('id',game,'rev',revision,
     'board',case when game_id is null then board - 'moves' else board end,'at',changed)
     order by changed desc),'[]'::jsonb) into saved from academy.boards280
     where owner=player and ((game_id is null and board->>'finished' is distinct from 'true') or game=game_id);
   return saved;
 end if;
 if game_id is null then raise exception 'Missing game'; end if;
 perform pg_advisory_xact_lock(hashtextextended(player::text,280));
 select revision into current_rev from academy.boards280 where owner=player and game=game_id;
 if current_rev=ticket then return jsonb_build_object('ack',ticket); end if;
 if position_data is null and current_rev is null then return jsonb_build_object('ack',ticket); end if;
 if current_rev is distinct from previous then return '{"conflict":true}'::jsonb; end if;
 if position_data is null then
   delete from academy.boards280 where owner=player and game=game_id;
 else
   if not coalesce(jsonb_typeof(position_data)='object' and octet_length(position_data::text)<=60000
    and position_data->>'kind' in ('arena','variants')
    and jsonb_typeof(position_data->'moves')='array'
    and jsonb_array_length(position_data->'moves') between 0 and 5000
    and length(position_data->>'start') between 15 and 150
    and length(position_data->>'fen') between 15 and 150,false)
   then raise exception 'Invalid practice position'; end if;
   if current_rev is null and (select count(*) from academy.boards280 where owner=player and board->>'finished' is distinct from 'true')>=32
   then return '{"full":true}'::jsonb; end if;
   insert into academy.boards280(owner,game,revision,board) values(player,game_id,ticket,position_data)
    on conflict(owner,game) do update set board=excluded.board,revision=excluded.revision,changed=now();
   -- Keep a bounded final position so the other open device can display mate.
   if position_data->>'finished'='true' then
     delete from academy.boards280 where owner=player and game in (
       select game from academy.boards280 where owner=player and board->>'finished'='true'
       order by changed desc,game offset 8
     );
   end if;
 end if;
 begin
   perform realtime.send('{}'::jsonb,'refresh','practice282-'||game_id::text,false);
 exception when others then
   -- A realtime outage must never roll back an accepted move.
   null;
 end;
 return jsonb_build_object('ack',ticket);
end $$;
