create schema gma_quick;
revoke all on schema gma_quick from public, anon, authenticated;
create table gma_quick.guests (
 id uuid primary key, proof text unique not null,
 expires timestamptz not null default now()+interval '7 days',
 ratings jsonb not null default '{"10+0":1000,"15+10":1000,"5+3":1000}',
 medals text[] not null default '{}', games integer not null default 0,
 owner_id uuid references auth.users(id) on delete cascade, claimed timestamptz,
 check ((owner_id is null)=(claimed is null))
);
create index guest_expiry on gma_quick.guests(expires) where owner_id is null;
create index guest_owner on gma_quick.guests(owner_id) where owner_id is not null;
create table gma_quick.history (
 guest_id uuid not null references gma_quick.guests(id) on delete cascade,
 game_id uuid not null, ended bigint not null, entry jsonb not null,
 primary key(guest_id,game_id)
);
create index latest_games on gma_quick.history(guest_id,ended desc);
create table gma_quick.active (
 game_id uuid primary key,
 white_id uuid not null references gma_quick.guests(id) on delete cascade,
 black_id uuid not null references gma_quick.guests(id) on delete cascade,
 game jsonb not null, check (white_id<>black_id)
);
create unique index active_white on gma_quick.active(white_id);
create unique index active_black on gma_quick.active(black_id);
-- Transactions serialize queue pairings and lock current games before committing moves.
alter table gma_quick.guests enable row level security;
alter table gma_quick.history enable row level security;
alter table gma_quick.active enable row level security;
revoke all on all tables in schema gma_quick from public,anon,authenticated;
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
-- Quick Play for the static host. The service entry verifies guest device proofs,
-- 13+ profile eligibility and chess rules. Only the service can invoke this RPC.
alter table gma_quick.guests
 add column seen timestamptz,
 add column queued_at timestamptz,
 add column queued_clock text,
 add column burst_at timestamptz,
 add column burst integer not null default 0;
create index guest_seen_337 on gma_quick.guests(seen) where owner_id is null;
create index guest_queue_337 on gma_quick.guests(queued_clock,queued_at) where queued_at is not null;
create table gma_quick.admission(slot text primary key, arrivals integer not null, created timestamptz not null default now());
alter table gma_quick.admission enable row level security;
revoke all on gma_quick.admission from public,anon,authenticated;

create function gma_quick.receipt(gid uuid) returns jsonb
language sql stable set search_path=pg_catalog as $$
 select jsonb_build_object('id',g.id,'ratings',g.ratings,'total',g.games,'medals',g.medals,'history',
  coalesce((select jsonb_agg(h.entry order by h.ended desc,h.game_id) from (
    select entry,ended,game_id from gma_quick.history where guest_id=gid order by ended desc,game_id limit 30
  ) h),'[]'::jsonb))
 from gma_quick.guests g where id=gid and owner_id is null;
$$;

-- A broadcast carries no move, identity, game detail or credential. Always re-read authoritative state.
create function gma_quick.notify_seat(gid uuid) returns void
language plpgsql set search_path=pg_catalog as $$
begin
 perform realtime.send('{}'::jsonb,'refresh','gm-quick-'||gid::text,false);
exception when others then
 -- The client also has a bounded resync timer. A notification outage must not roll back play.
 return;
end $$;
create function gma_quick.expire_match(a gma_quick.active, ms bigint) returns jsonb
language plpgsql set search_path=pg_catalog as $$
declare g jsonb:=a.game;
 turn text:=case when jsonb_array_length(g->'moves')%2=0 then 'w' else 'b' end;
 other_side text:=case when turn='w' then 'b' else 'w' end;
begin
 if ms < (g->>'since')::bigint+(g->'times'->>turn)::bigint then return g; end if;
 g:=jsonb_set(g,array['times',turn],'0'::jsonb)||jsonb_build_object('since',ms,'result',
   case when g->>'bare'=other_side then 'draw' else other_side end,'reason','Time expired');
 perform gma_quick.finish_match(a.game_id,a.white_id,a.black_id,g);
 perform gma_quick.notify_seat(a.white_id);
 perform gma_quick.notify_seat(a.black_id);
 return g;
end $$;

create function public.academy_quick337(op text, proof_hash text, details jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
 t timestamptz:=clock_timestamp(); ms bigint;
 gid uuid; uid uuid; opp uuid; active_id uuid; w uuid; b uuid;
 seat gma_quick.guests%rowtype; a gma_quick.active%rowtype;
 g jsonb; state jsonb; lobby jsonb; receipt jsonb; done jsonb;
 pace text; side text; turn text; n integer; duration integer; remain integer; won boolean;
begin
 if coalesce(op,'') not in ('session','library','claim','seek','cancel','sync','inspect','move','resign','solve')
 then raise exception 'Invalid action'; end if;
 if op in ('library','claim') then
   uid:=(details->>'account')::uuid;
   if uid is null then raise exception 'Member required'; end if;
 end if;
 if op='library' then
  return jsonb_build_object(
   'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',id,'ratings',ratings,'total',games,'medals',medals) order by claimed desc)
    from gma_quick.guests where owner_id=uid),'[]'::jsonb),
   'medals',coalesce((select jsonb_agg(distinct m) from gma_quick.guests q cross join lateral unnest(q.medals) m where q.owner_id=uid),'[]'::jsonb),
   'history',coalesce((select jsonb_agg(h.entry order by h.ended desc,h.game_id) from (
      select r.* from gma_quick.history r join gma_quick.guests q on q.id=r.guest_id
      where q.owner_id=uid order by r.ended desc,r.game_id limit 30 offset greatest(0,(details->>'offset')::int)
     ) h),'[]'::jsonb));
 end if;
 if proof_hash is null or proof_hash !~ '^[a-f0-9]{64}$' then raise exception 'Missing proof';end if;
 perform pg_advisory_xact_lock(hashtextextended(proof_hash,337));
 select * into seat from gma_quick.guests where proof=proof_hash;
 if not found then
   if op<>'session' then return '{"expired":true}'::jsonb; end if;
   insert into gma_quick.admission(slot,arrivals) values(details->>'slot',1)
     on conflict (slot) do update set arrivals=gma_quick.admission.arrivals+1 returning arrivals into n;
   if n>120 then return '{"limited":true}'::jsonb; end if;
   insert into gma_quick.guests(id,proof,seen) values(gen_random_uuid(),proof_hash,t) returning * into seat;
 end if;
 gid:=seat.id;
 if op='claim' and seat.owner_id is not null then
   return jsonb_build_object('claimed',seat.owner_id=uid and gid=(details->>'guest')::uuid,'guest',gid,'account',uid);
 end if;
 select * into a from gma_quick.active where white_id=gid or black_id=gid for update;
 if seat.owner_id is not null or (seat.expires<=t and a.game_id is null) then return '{"expired":true}'::jsonb;end if;
 if op='session' then
   update gma_quick.guests set seen=t where id=gid;
   return jsonb_build_object('id',gid);
 end if;
 if op='claim' then
   if a.game_id is not null or gid is distinct from (details->>'guest')::uuid then return '{"claimed":false}'::jsonb;end if;
   update gma_quick.guests set owner_id=uid,claimed=t,queued_at=null,queued_clock=null,seen=null
     where id=gid and owner_id is null and queued_at is null and not exists(select 1 from gma_quick.active where gid in (white_id,black_id));
   return jsonb_build_object('claimed',found,'guest',gid,'account',uid);
 end if;
 if op='seek' then perform pg_advisory_xact_lock(337,1); end if;
 update gma_quick.guests set seen=t,
  burst=case when burst_at is null or burst_at<t-interval '10 seconds' then 1 else burst+1 end,
  burst_at=case when burst_at is null or burst_at<t-interval '10 seconds' then t else burst_at end
  where id=gid returning * into seat;
 if seat.burst>60 then return '{"limited":true}'::jsonb;end if;
 if a.game_id is null and op in ('seek','cancel') then
    select * into a from gma_quick.active where gid in (white_id,black_id) for update;
 end if;
 if op='seek' and a.game_id is null then
   pace:=details->>'clock';
   duration:=case pace when '5+3' then 300000 when '10+0' then 600000 when '15+10' then 900000 end;
   if duration is null then raise exception 'Unknown clock';end if;
   select id into opp from gma_quick.guests where id<>gid and queued_clock=pace
    and queued_at is not null and seen>t-interval '16 seconds' and expires>t and owner_id is null
    order by queued_at limit 1 for update skip locked;
   if opp is null then
     update gma_quick.guests set queued_at=t,queued_clock=pace where id=gid returning * into seat;
   else
     w:=case when random()<0.5 then gid else opp end; b:=case when w=gid then opp else gid end;
     active_id:=gen_random_uuid();
     insert into gma_quick.active values(active_id,w,b,jsonb_build_object('id',active_id,'clock',pace,
      'since',floor(extract(epoch from clock_timestamp())*1000)::bigint,'moves','[]'::jsonb,
      'times',jsonb_build_object('w',duration,'b',duration))) returning * into a;
     update gma_quick.guests set queued_at=null,queued_clock=null where id in (gid,opp);
     perform gma_quick.notify_seat(opp);
   end if;
 elsif a.game_id is null and (op='cancel' or (seat.queued_at is not null and t-seat.queued_at>interval '10 minutes')) then
   update gma_quick.guests set queued_at=null,queued_clock=null where id=gid returning * into seat;
 end if;
 ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 if a.game_id is not null then
   side:=case when gid=a.white_id then 'w' else 'b' end;
   opp:=case when side='w' then a.black_id else a.white_id end;
   g:=gma_quick.expire_match(a,ms);
   turn:=case when jsonb_array_length(g->'moves')%2=0 then 'w' else 'b' end;
   if op in ('move','resign') and not g?'result' and a.game_id=(details->>'game')::uuid
      and (op='resign' or (turn=side and (details->>'ply')::int=jsonb_array_length(g->'moves'))) then
     remain:=(g->'times'->>turn)::int-greatest(ms-(g->>'since')::bigint,0);
     if op='resign' then
       g:=jsonb_set(g,array['times',turn],to_jsonb(remain)) || jsonb_build_object(
       'result',case when side='w' then 'b' else 'w' end,'since',ms,'reason','Resignation');
     elsif turn=side and (details->>'ply')::int=jsonb_array_length(g->'moves') then
       remain:=remain+case g->>'clock' when '5+3' then 3000 when '15+10' then 10000 else 0 end;
       g:=jsonb_set(g,array['times',turn],to_jsonb(remain))||jsonb_build_object(
         'moves',(g->'moves')||jsonb_build_array(details->>'move'),'since',ms,'bare',details->>'bare');
       if details->>'result' in ('w','b','draw') then
         g:=g||jsonb_build_object('result',details->>'result','reason',details->>'reason');
       end if;
     end if;
     if g?'result' then
       perform gma_quick.finish_match(a.game_id,a.white_id,a.black_id,g);
     else
       update gma_quick.active set game=g where game_id=a.game_id;
     end if;
     perform gma_quick.notify_seat(opp);
   end if;
   state:=jsonb_build_object('type','game','game',g-'bare','side',side,'now',ms);
 elsif seat.queued_at is not null then
   state:=jsonb_build_object('type','queued','clock',seat.queued_clock,'since',floor(extract(epoch from seat.queued_at)*1000)::bigint);
 else
   state:='{"type":"idle"}'::jsonb;
   if op='solve' then
     update gma_quick.guests set medals=array_append(medals,'Daily mate') where id=gid and not ('Daily mate'=any(medals));
     won:=true;
   end if;
   if details->>'current' is not null then
     select entry into done from gma_quick.history where guest_id=gid and game_id=(details->>'current')::uuid;
     if done is not null then
       state:=jsonb_build_object('type','game','side',done->>'side','now',ms,'game',
         (done-'side'-'change'-'ended')||jsonb_build_object('since',done->'ended','times',jsonb_build_object('w',0,'b',0)));
     end if;
   end if;
 end if;
 if op='inspect' then return jsonb_build_object('state',state);end if;
 if details->>'initial'='true' or op='solve' or (state->'game')?'result' then receipt:=gma_quick.receipt(gid);end if;
 if a.game_id is null or details->>'initial'='true' then
   select jsonb_build_object('type','lobby','online',count(*),'openings',jsonb_build_object(
     '10+0',count(*) filter(where queued_clock='10+0' and seen>t-interval '16 seconds'),
     '15+10',count(*) filter(where queued_clock='15+10' and seen>t-interval '16 seconds'),
     '5+3',count(*) filter(where queued_clock='5+3' and seen>t-interval '16 seconds')))
    into lobby from gma_quick.guests where owner_id is null and seen>t-interval '45 seconds' and expires>t;
 end if;
 return jsonb_build_object('lobby',lobby,'state',state,'progress',receipt,'solved',coalesce(won,false));
end $$;

create function gma_quick.housekeeping() returns void language plpgsql set search_path=pg_catalog as $$
declare a gma_quick.active%rowtype; ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
begin
 for a in select * from gma_quick.active where (game->>'since')::bigint+
 ((game->'times')->>case when jsonb_array_length(game->'moves')%2=0 then 'w' else 'b' end)::bigint<=ms
 limit 200 for update skip locked loop
   perform gma_quick.expire_match(a,ms);
 end loop;
 update gma_quick.guests set queued_at=null,queued_clock=null where queued_at is not null and seen<clock_timestamp()-interval '16 seconds';
 delete from gma_quick.admission where created<clock_timestamp()-interval '10 minutes';
 delete from gma_quick.guests g where owner_id is null and expires<=now() and not exists
   (select 1 from gma_quick.active match_row where g.id in (match_row.white_id,match_row.black_id));
end $$;
revoke all on all functions in schema gma_quick from public,anon,authenticated,service_role;
revoke all on function public.academy_quick337(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_quick337(text,text,jsonb) to service_role;
select cron.schedule('gm-quick-337-cleanup','* * * * *','select gma_quick.housekeeping()');
notify pgrst,'reload schema';
