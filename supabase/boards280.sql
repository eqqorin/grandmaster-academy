-- Only resumable, unrated boards. No match seats, reviews, clocks or rating writes.
create table academy.boards280 (
 owner uuid not null references auth.users(id) on delete cascade,
 game uuid not null, revision uuid not null, board jsonb not null,
 changed timestamptz not null default now(),
 primary key(owner,game)
);
alter table academy.boards280 enable row level security;
revoke all on academy.boards280 from public,anon,authenticated;

create function academy.board280(player uuid, game_id uuid, previous uuid, ticket uuid, position_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_rev uuid; saved jsonb;
begin
 if player is null or player is distinct from auth.uid() or not coalesce(gma_access.valid_user(),false)
 then raise exception 'Account changed'; end if;
 if ticket is null then
   select coalesce(jsonb_agg(jsonb_build_object('id',game,'rev',revision,
     'board',case when game_id is null then board - 'moves' else board end,'at',changed)
     order by changed desc),'[]'::jsonb) into saved from academy.boards280
     where owner=player and (game_id is null or game=game_id);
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
   if current_rev is null and (select count(*) from academy.boards280 where owner=player)>=32
   then return '{"full":true}'::jsonb; end if;
   insert into academy.boards280(owner,game,revision,board) values(player,game_id,ticket,position_data)
    on conflict(owner,game) do update set board=excluded.board,revision=excluded.revision,changed=now();
 end if;
 return jsonb_build_object('ack',ticket);
end $$;
revoke all on function academy.board280 from public,anon,authenticated;
grant execute on function academy.board280 to authenticated;
create function public.academy_board280(player uuid,game_id uuid default null,previous uuid default null,
 ticket uuid default null,position_data jsonb default null)
returns jsonb language sql security invoker set search_path='' as $$
 select academy.board280(player,game_id,previous,ticket,position_data)
$$;
revoke all on function public.academy_board280 from public,anon,authenticated;
grant execute on function public.academy_board280 to authenticated;
notify pgrst,'reload schema';
