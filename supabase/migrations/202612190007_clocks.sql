-- Keep the historical aggregate for public profiles and Hall standings.
alter table academy.games drop constraint games_inc_check, drop constraint games_seconds_check,
 add constraint game_clock_valid check (
 (seconds between 30 and 10800 and seconds%30=0 and inc between 0 and 60)
 or (seconds in (86400,172800,259200,432000,604800,864000,1209600) and inc=0));
create function academy.clock_pool(secs int,bonus int) returns text language sql immutable set search_path='' as $$
 select case when secs>=86400 then 'Daily' when secs+40*bonus<180 then 'Bullet'
 when secs+40*bonus<600 then 'Blitz' when secs+40*bonus<1800 then 'Rapid' else 'Classical' end
$$;
create table academy.clock_ratings(
 player text references academy.players(id) on delete cascade, pool text,
 rating integer not null, played integer not null default 0, primary key(player,pool));
alter table academy.clock_ratings enable row level security;
revoke all on academy.clock_ratings from public,anon,authenticated;
insert into academy.clock_ratings(player,pool,rating)
 select id,k,rating from academy.players cross join unnest(array['Bullet','Blitz','Rapid','Classical','Daily']) k;
create function academy.seed_clocks() returns trigger language plpgsql set search_path='' as $$
begin
 insert into academy.clock_ratings(player,pool,rating)
 select new.id,k,new.rating from unnest(array['Bullet','Blitz','Rapid','Classical','Daily']) k;
 return new;
end $$;
create trigger new_clock_ratings after insert on academy.players for each row execute function academy.seed_clocks();
CREATE OR REPLACE FUNCTION academy.finish(g academy.games, outcome text, why text)
 RETURNS academy.games
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare wr int; br int; score numeric; category text:=academy.clock_pool(g.seconds,g.inc);
begin
 if g.result is not null then return g; end if;
 g.result:=outcome;g.reason:=why;g.offer:=null;
 if g.rated and outcome<>'cancelled' then
   perform 1 from academy.players where id in (g.w,g.b) order by id for update;
   select rating into strict wr from academy.players where id=g.w;
   select rating into strict br from academy.players where id=g.b;
   score:=case outcome when '1-0' then 1 when '0-1' then 0 else 0.5 end;
   g.delta:=round(32*(score-1/(1+power(10::numeric,(br-wr)/400.0))));
   update academy.players set rating=rating+case when id=g.w then g.delta else -g.delta end where id in (g.w,g.b);
   select rating into strict wr from academy.clock_ratings where player=g.w and pool=category;
   select rating into strict br from academy.clock_ratings where player=g.b and pool=category;
   g.delta:=round(32*(score-1/(1+power(10::numeric,(br-wr)/400.0))));
   update academy.clock_ratings set played=played+1,rating=rating+case when player=g.w then g.delta else -g.delta end
     where pool=category and player in (g.w,g.b);
 end if;
 return g;
end $function$
;
CREATE OR REPLACE FUNCTION public.academy_play(actor text, op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 g academy.games; old_game academy.games; me academy.players;
 t timestamptz; elapsed bigint; white_turn boolean; mine boolean;
 target uuid:=(args->>'id')::uuid;
 secs int:=(args->>'seconds')::int; bonus int:=(args->>'inc')::int;
 ranked boolean:=coalesce((args->>'rated')::boolean,false);
 guest boolean:=left(actor,2)='g:';
 other text; kind_in text; r jsonb; board jsonb; since_time timestamptz;
begin
 if actor is null or actor !~ '^(u:[0-9a-f-]{36}|g:[0-9a-f]{64})$' then raise exception 'Invalid player';end if;
 if not guest then
   if not exists(select 1 from auth.users where id=substring(actor from 3)::uuid and email_confirmed_at is not null) then raise exception 'Verify your email';end if;
   if op='profile' then
     if args->>'name' is null or args->>'name' !~ '^[a-zA-Z][a-zA-Z0-9_]{2,19}$' or lower(args->>'name') like 'guest%' then raise exception 'Invalid player name';end if;
     insert into academy.players(id,handle) values(actor,args->>'name') on conflict(id) do update set handle=excluded.handle;
   end if;
   select * into me from academy.players where id=actor;
 end if;
 if op in ('lobby','profile','leaders') then
   since_time:=case args->>'period' when 'day' then date_trunc('day',now(),'UTC') when 'week' then date_trunc('week',now(),'UTC') else '-infinity'::timestamptz end;
   select coalesce(jsonb_agg(to_jsonb(x)),'[]') into board from (
     select p.handle,p.rating,sum(case when a.result='1/2-1/2' then 0.5 when (a.w=p.id)=(a.result='1-0') then 1 else 0 end) points,count(*) played
     from academy.games a join academy.players p on p.id in(a.w,a.b)
     where a.rated and a.result in ('1-0','0-1','1/2-1/2') and a.stamp>=since_time
     group by p.id order by case when args->>'period' in ('day','week') then sum(case when a.result='1/2-1/2' then 0.5 when (a.w=p.id)=(a.result='1-0') then 1 else 0 end) else p.rating end desc,p.rating desc,p.handle limit 25
   ) x;
   select jsonb_build_object('wins',count(*) filter(where (a.w=actor and result='1-0') or (a.b=actor and result='0-1')),
   'draws',count(*) filter(where result='1/2-1/2'),'games',count(*)) into r from academy.games a where actor in (a.w,a.b) and result in ('1-0','0-1','1/2-1/2');
   return jsonb_build_object('name',me.handle,
     'ratings',(select jsonb_object_agg(pool,rating) from academy.clock_ratings where player=actor),
     'daily',(select coalesce(jsonb_agg(to_jsonb(d) order by d.due),'[]') from (
       select a.id,a.seconds,a.kind,a.rated,a.b is null waiting,a.reserved=actor invited,
        coalesce(p.handle,'Waiting for opponent') opponent,
        a.b is not null and ((a.w=actor)=(cardinality(a.moves)%2=0)) as mine,
        a.stamp+case when a.b is null then interval '7 days' else
          (case when cardinality(a.moves)%2=0 then a.white_ms else a.black_ms end)*interval '1 millisecond' end as due
       from academy.games a left join academy.players p on p.id=case when a.w=actor then a.b else a.w end
       where a.seconds>=86400 and a.result is null and actor in (a.w,a.b,a.reserved)
     ) d),'rating',me.rating,'stats',r,'leaders',board,
     'active',(select id from academy.games a where (actor in (a.w,a.b) or reserved=actor) and result is null and seconds<86400 order by stamp desc limit 1),
     'history',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select id,result,reason,stamp,w=actor as white,rated from academy.games where actor in (w,b) and result in ('1-0','0-1','1/2-1/2') order by stamp desc limit 20)x));
 end if;
 if op in ('friend','queue','rematch','join') then
   -- Serialize short seating transactions. In-game moves lock only their own row.
   perform pg_advisory_xact_lock(918251);
   if not guest and me.id is null then raise exception 'Choose a player name';end if;
   update academy.games set result='cancelled',reason='Expired',version=version+1 where result is null and b is null
    and stamp<clock_timestamp()-case when seconds>=86400 then interval '7 days' when kind='queue' then interval '2 minutes' else interval '30 minutes' end;
   if op in ('join','rematch') then
     select seconds,inc into secs,bonus from academy.games where id=target;
   end if;
   if secs>=86400 then
     if guest then raise exception 'Sign in to match'; end if;
     if (select count(*) from academy.games where actor in(w,b) and seconds>=86400 and result is null)>=20 then raise exception 'Daily game limit reached'; end if;
     if op='queue' and exists(select from academy.games where w=actor and result is null and b is null and kind='queue' and rated=ranked and seconds=secs) then raise exception 'Already in this queue';end if;
   elsif exists(select 1 from academy.games where actor in(w,b) and result is null and seconds<86400) then raise exception 'Resume your existing game';end if;
   if op='queue' then
     if guest and ranked then raise exception 'Sign in to match';end if;
     if not ranked then
       select a.* into g from academy.games a
       where a.result is null and a.b is null and a.kind='queue' and not a.rated
         and a.seconds=secs and a.inc=bonus
       order by a.stamp limit 1 for update;
     else
     select a.* into g from academy.games a join academy.clock_ratings p on p.player=a.w and p.pool=academy.clock_pool(secs,bonus)
      join academy.clock_ratings mine_rating on mine_rating.player=actor and mine_rating.pool=p.pool
      where a.result is null and a.b is null and a.kind='queue' and a.rated=ranked and a.seconds=secs and a.inc=bonus
       and abs(p.rating-mine_rating.rating)<=200+5*extract(epoch from now()-a.stamp)
      order by abs(p.rating-mine_rating.rating),a.stamp limit 1 for update of a;
     end if;
   elsif op='join' then
     select * into g from academy.games where id=target and kind<>'queue' and b is null and result is null and (reserved is null or reserved=actor) for update;
     if not found then raise exception 'Invite unavailable';end if;
   elsif op='rematch' then
     select * into old_game from academy.games where id=target and actor in(w,b) and result in ('1-0','0-1','1/2-1/2');
     if not found then raise exception 'No completed game';end if;
     other:=case when old_game.w=actor then old_game.b else old_game.w end;
     secs:=old_game.seconds;bonus:=old_game.inc;
     select * into g from academy.games where w=other and reserved=actor and seconds=secs and inc=bonus and result is null and b is null for update;
   end if;
   if g.id is null then
     if exists(select 1 from academy.games where w=actor and stamp>now()-interval '1 minute' and result='cancelled' offset 9) then raise exception 'Please wait a minute';end if;
     insert into academy.games(w,kind,reserved,rated,seconds,inc,white_ms,black_ms)
      values(actor,op,other,op='queue' and ranked,secs,bonus,secs*1000,secs*1000) returning * into g;
   else
     if g.w=actor then raise exception 'Cannot play yourself';end if;
     if (g.kind='rematch' and g.w=(select a.w from academy.games a where a.result in ('1-0','0-1','1/2-1/2') and actor in(a.w,a.b) and g.w in(a.w,a.b) order by a.stamp desc limit 1))
       or (g.kind<>'rematch' and random()<0.5) then g.b:=g.w;g.w:=actor;
     else g.b:=actor;end if;
     g.stamp:=clock_timestamp();g:=academy.save_game(g);
   end if;
 else
   select * into g from academy.games where id=target and (actor in(w,b) or reserved=actor) for update;
   if not found then raise exception 'Game unavailable';end if;
   t:=clock_timestamp();
   if g.result is null and g.b is null then
     if t-g.stamp>(case when g.seconds>=86400 then interval '7 days' when g.kind='queue' then interval '2 minutes' else interval '30 minutes' end) or op='cancel' then
       g:=academy.finish(g,'cancelled','Cancelled');g:=academy.save_game(g);
     elsif op<>'read' then raise exception 'Waiting for opponent';end if;
   elsif g.result is null then
     white_turn:=cardinality(g.moves)%2=0;
     mine:=white_turn=(g.w=actor);
     elapsed:=greatest(0,floor(extract(epoch from t-g.stamp)*1000));
     if white_turn then g.white_ms:=greatest(0,g.white_ms-elapsed);else g.black_ms:=greatest(0,g.black_ms-elapsed);end if;
     g.stamp:=t;
     if least(g.white_ms,g.black_ms)=0 then

       -- Replay only on flag fall, using the persisted, validated UCI moves.
       -- Board indices start at a1=1. Uppercase represents White.
       declare
         squares text[] := string_to_array('RNBQKBNRPPPPPPPP................................pppppppprnbqkbnr',null);
         u text; piece text; src int; dst int; remaining text;
       begin
         foreach u in array g.moves loop
           src := ascii(u)-96 + 8*(substr(u,2,1)::int-1);
           dst := ascii(substr(u,3,1))-96 + 8*(substr(u,4,1)::int-1);
           piece := squares[src];
           if lower(piece)='p' then
             if squares[dst]='.' and abs(dst-src) in (7,9) then
               squares[dst + case when piece='P' then -8 else 8 end] := '.';
             end if;
             if length(u)=5 then
               piece := case when piece='P' then upper(right(u,1)) else lower(right(u,1)) end;
             end if;
           elsif lower(piece)='k' and abs(dst-src)=2 then
             if dst>src then
               squares[src+1] := squares[src+3]; squares[src+3] := '.';
             else
               squares[src-1] := squares[src-4]; squares[src-4] := '.';
             end if;
           end if;
           squares[dst] := piece;
           squares[src] := '.';
         end loop;
         remaining := array_to_string(squares,'');
         if (white_turn and remaining !~ '[prnbq]') or
            (not white_turn and remaining !~ '[PRNBQ]') then
           g:=academy.finish(g,'1/2-1/2','Time — opponent has only a king');
         else
           g:=academy.finish(g,case when white_turn then '0-1' else '1-0' end,'Time');
         end if;
         g:=academy.save_game(g);
       end;

     elsif op<>'read' then
       if (args->>'version')::int is distinct from g.version then raise exception 'Stale game';end if;
       if op='move' then
         if not mine then raise exception 'Wait for your turn';end if;
         if args->>'move' is null or args->>'move' !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then raise exception 'Invalid move';end if;
         g.moves:=array_append(g.moves,args->>'move');
         if g.seconds>=86400 then g.white_ms:=g.seconds*1000;g.black_ms:=g.seconds*1000;
         elsif white_turn then g.white_ms:=g.white_ms+1000*g.inc;else g.black_ms:=g.black_ms+1000*g.inc;end if;
         if g.offer<>actor then g.offer:=null;end if;
         if args->>'outcome' is not null then g:=academy.finish(g,args->>'outcome',args->>'reason');
         elsif cardinality(g.moves)>=600 then g:=academy.finish(g,'1/2-1/2','Move limit');end if;
       elsif op='resign' then g:=academy.finish(g,case when actor=g.w then '0-1' else '1-0' end,'Resignation');
       elsif op='offer' and g.offer is null then g.offer:=actor;
       elsif op='accept' and g.offer<>actor then g:=academy.finish(g,'1/2-1/2','Agreement');
       elsif op='decline' and g.offer is not null then g.offer:=null;
       else raise exception 'Action unavailable';end if;
       g:=academy.save_game(g);
     end if;
   end if;
 end if;
 return (to_jsonb(g)-array['w','b','reserved','offer'])||jsonb_build_object(
 'pool',academy.clock_pool(g.seconds,g.inc),
 'side',case when g.w=actor then 'w' else 'b' end,'waiting',g.b is null,'invited',g.reserved=actor and g.b is null,
 'offer',case when g.offer=actor then 'sent' when g.offer is not null then 'received' end,
 'white',coalesce((select handle from academy.players where id=g.w),'Guest'),
 'black',coalesce((select handle from academy.players where id=g.b),'Guest'));
end $function$
;
revoke all on function public.academy_play(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_play(text,text,jsonb) to service_role;

-- Run the existing authoritative flag adjudication even when both players are offline.
create function academy.expire_daily() returns void language plpgsql set search_path='' as $$
declare item record;
begin
 for item in select id,w from academy.games where result is null and seconds>=86400
   and stamp+case when b is null then interval '7 days' else
   (case when cardinality(moves)%2=0 then white_ms else black_ms end)*interval '1 millisecond' end < clock_timestamp()
   order by stamp limit 100 for update skip locked loop
   perform public.academy_play(item.w,'read',jsonb_build_object('id',item.id));
 end loop;
end $$;
revoke all on function academy.expire_daily() from public,anon,authenticated;
