-- Private, unrated setup games. Neither clocks nor skill scores are shared
-- with the standard matchmaking, leaderboard, beta or rewards tables.
create schema academy_custom119;
revoke all on schema academy_custom119 from public,anon,authenticated,service_role;
create table academy.custom119(
  id uuid primary key default gen_random_uuid(),
  host text not null,
  guest text not null check(guest<>host),
  host_side text not null check(host_side in ('w','b')),
  fen text not null check(length(fen) between 25 and 128 and split_part(fen,' ',2) in ('w','b')),
  moves text[] not null default '{}' check(cardinality(moves)<=600),
  seconds integer not null check(seconds in (0,180,300,600,900)),
  white_ms integer not null check(white_ms between 0 and seconds*1000),
  black_ms integer not null check(black_ms between 0 and seconds*1000),
  stamp timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default clock_timestamp(),
  version integer not null default 1 check(version>0),
  status text not null default 'pending' check(status in ('pending','active','declined','cancelled','finished')),
  result text check(result in ('1-0','0-1','1/2-1/2')),
  reason text not null default '',
  check((status='finished')=(result is not null)),
  foreign key(host,guest) references academy.connections(src,dst) on delete cascade,
  foreign key(guest,host) references academy.connections(src,dst) on delete cascade
);
create index custom119_host on academy.custom119(host,guest,stamp desc);
create index custom119_guest on academy.custom119(guest,host,stamp desc);
create unique index custom119_pair on academy.custom119(least(host,guest),greatest(host,guest))
  where status in ('pending','active');
alter table academy.custom119 enable row level security;
revoke all on academy.custom119 from public,anon,authenticated,service_role;

create function academy_custom119.member(who text) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select from academy.players p join auth.users u on p.id='u:'||u.id
   where p.id=who and p.handle is not null and u.email_confirmed_at is not null
     and u.deleted_at is null and not coalesce(u.is_anonymous,false)
     and (u.banned_until is null or u.banned_until<=now()))
$$;
create function academy_custom119.friends(who text) returns table(id text,handle text)
language sql stable security invoker set search_path='' as $$
 select p.id,p.handle from academy.connections c
   join academy.connections d on d.src=c.dst and d.dst=c.src
   join academy.players p on p.id=c.dst
 where c.src=who and not c.blocked and not d.blocked and p.id<>who
   and academy_custom119.member(p.id)
$$;

-- The service runs the chess engine. Reject malformed fields independently,
-- including invalid rank widths, adjacent digits and multiple/missing kings.
create function academy_custom119.valid_fen(position119 text) returns boolean
language plpgsql immutable strict security invoker set search_path='' as $$
declare pieces text:=split_part(position119,' ',1); row119 text;
begin
 if length(position119) not between 25 and 128
   or position119 !~ '^[prnbqkPRNBQK1-8]{1,8}(/[prnbqkPRNBQK1-8]{1,8}){7} [wb] (-|K?Q?k?q?) (-|[a-h][36]) (0|[1-9][0-9]{0,8}) [1-9][0-9]{0,8}$'
   or position119 like '%  %' or pieces ~ '[1-8][1-8]'
   or length(pieces)-length(replace(pieces,'K',''))<>1
   or length(pieces)-length(replace(pieces,'k',''))<>1
   or split_part(pieces,'/',1) ~ '[pP]' or split_part(pieces,'/',8) ~ '[pP]' then return false;end if;
 foreach row119 in array string_to_array(pieces,'/') loop
   if (select sum(case when c ~ '[1-8]' then c::int else 1 end)
       from unnest(string_to_array(row119,null)) c)<>8 then return false;end if;
 end loop;
 return true;
end $$;

create function academy_custom119.turn_of(g academy.custom119) returns text
language sql immutable strict security invoker set search_path='' as $$
 select case when (split_part(g.fen,' ',2)='w')=(cardinality(g.moves)%2=0) then 'w' else 'b' end
$$;
-- Match normal-game time adjudication: a lone king cannot win on time.
-- Replay the validated UCI record only on flag fall, from this exact FEN.
create function academy_custom119.bare_king(g academy.custom119,color119 text) returns boolean
language plpgsql immutable strict security invoker set search_path='' as $$
declare
 layout text:=split_part(g.fen,' ',1);
 squares text[]; u text; piece text; src int; dst int;
begin
 for i in 1..8 loop layout:=replace(layout,i::text,repeat('.',i));end loop;
 select string_to_array(string_agg(rank119,'' order by n desc),null) into squares
   from unnest(string_to_array(layout,'/')) with ordinality row119(rank119,n);
 foreach u in array g.moves loop
   src:=ascii(u)-96+8*(substr(u,2,1)::int-1);
   dst:=ascii(substr(u,3,1))-96+8*(substr(u,4,1)::int-1);
   piece:=squares[src];
   if lower(piece)='p' then
     if squares[dst]='.' and abs(dst-src) in (7,9) then
       squares[dst+case when piece='P' then -8 else 8 end]:='.';
     end if;
     if length(u)=5 then piece:=case when piece='P' then upper(right(u,1)) else right(u,1) end;end if;
   elsif lower(piece)='k' and abs(dst-src)=2 then
     if dst>src then squares[src+1]:=squares[src+3];squares[src+3]:='.';
     else squares[src-1]:=squares[src-4];squares[src-4]:='.';end if;
   end if;
   squares[dst]:=piece;squares[src]:='.';
 end loop;
 return array_to_string(squares,'') !~ (case when color119='w' then '[PRNBQ]' else '[prnbq]' end);
end $$;

-- Pure clock projection. Polls never reset a running clock. Mutations apply
-- this only after locking the current row and sampling the server clock.
create function academy_custom119.tick(g academy.custom119,t timestamptz) returns academy.custom119
language plpgsql immutable strict security invoker set search_path='' as $$
declare elapsed integer;
begin
 if g.status='pending' and g.created_at+interval '24 hours'<=t then
   g.status:='cancelled';g.reason:='Invitation expired';g.stamp:=g.created_at+interval '24 hours';
 elsif g.status='active' and g.seconds>0 then
   elapsed:=least(900000,greatest(0,floor(extract(epoch from t-g.stamp)*1000)))::integer;
   if academy_custom119.turn_of(g)='w' then
     g.white_ms:=greatest(0,g.white_ms-elapsed);
   else
     g.black_ms:=greatest(0,g.black_ms-elapsed);
   end if;
   if least(g.white_ms,g.black_ms)=0 then
     g.status:='finished';g.reason:='Time';g.stamp:=t;
     if academy_custom119.bare_king(g,case when g.white_ms=0 then 'b' else 'w' end) then
       g.reason:='Time — opponent has only a king';g.result:='1/2-1/2';
     else
       g.result:=case when g.white_ms=0 then '0-1' else '1-0' end;
     end if;
   end if;
 end if;
 return g;
end $$;

create function academy_custom119.view_game(g academy.custom119,who text,peer text) returns jsonb
language sql stable strict security invoker set search_path='' as $$
 select jsonb_build_object('id',g.id,'version',g.version,'status',g.status,'host',g.host=who,
   'opponent',peer,'side',case when g.host=who then g.host_side when g.host_side='w' then 'b' else 'w' end,
   'fen',g.fen,'moves',g.moves,'seconds',g.seconds,'whiteMs',g.white_ms,'blackMs',g.black_ms,
   'result',g.result,'reason',g.reason)
$$;

-- Expire only boards affecting this list or the two capacity checks. The version check
-- prevents a concurrently committed move from being overwritten by cleanup.
create function academy_custom119.expire(who text,peer text,t timestamptz) returns void
language plpgsql security invoker set search_path='' as $$
declare g academy.custom119;
begin
 for g in select x.* from academy.custom119 x
   where (x.host in (who,peer) or x.guest in (who,peer)) and
    ((x.status='pending' and x.created_at<=t-interval '24 hours') or
     (x.status='active' and x.seconds>0 and x.stamp+least(x.white_ms,x.black_ms)*interval '1 millisecond'<=t))
   order by x.id
 loop
   g:=academy_custom119.tick(g,t);
   if g.status in ('finished','cancelled') then
     update academy.custom119 set status=g.status,reason=g.reason,result=g.result,stamp=g.stamp,
       white_ms=g.white_ms,black_ms=g.black_ms,version=g.version+1
       where id=g.id and version=g.version;
   end if;
 end loop;
end $$;
create function academy_custom119.full_board(who text,peer text) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select from unnest(array[who,peer]) p
   where (select count(*) from academy.custom119 x where x.status='active' and p in (x.host,x.guest))>=3)
$$;

create function academy_custom119.play(actor text,op text,args jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 g academy.custom119;
 peer text; nickname text; t timestamptz; current_state text; side text;
 secs integer; key119 uuid; victor text:=args->>'outcome'; why text:=args->>'reason';
 invalid constant jsonb:='{"error":"invalid"}';
 unavailable constant jsonb:='{"error":"unavailable"}';
 busy constant jsonb:='{"error":"limit"}';
begin
 if actor is null or actor !~ '^u:[0-9a-f-]{36}$' or not academy_custom119.member(actor) then return unavailable;end if;
 if op is null or op not in ('list','invite','read','accept','decline','cancel','resign','move')
   or jsonb_typeof(args) is distinct from 'object' or octet_length(args::text)>700 then return invalid;end if;
 if op='list' then
   if args<>'{}' then return invalid;end if;
   t:=clock_timestamp();
   perform academy_custom119.expire(actor,null,t);
   return (with peers as materialized (select * from academy_custom119.friends(actor)),
   boards as (
    select x.id,x.status,x.guest,x.stamp,p.handle from academy.custom119 x join peers p on
      p.id=case when x.host=actor then x.guest else x.host end
    where actor in (x.host,x.guest) and x.status in ('pending','active','finished')
   ), chosen as (
    select b.id,case when b.status='pending' and b.guest=actor then 1
                     when b.status='active' then 2 when b.status='pending' then 3 else 4 end priority,
           b.stamp,b.handle
      from boards b where b.status<>'finished'
    union all
    (select b.id,4,b.stamp,b.handle from boards b where b.status='finished' order by b.stamp desc,b.id limit 5)
   )
   select jsonb_build_object('friends',coalesce((select jsonb_agg(p.handle order by lower(p.handle)) from peers p),'[]'),
     'games',coalesce((select jsonb_agg(academy_custom119.view_game(academy_custom119.tick(x,t),actor,c.handle)
       order by c.priority,c.stamp desc,c.id) from chosen c join academy.custom119 x on x.id=c.id),'[]')));
 end if;

 if op='invite' then
   if args-array['fen','side','seconds','handle']<>'{}'
      or coalesce(args->>'handle','') !~ '^[a-zA-Z][a-zA-Z0-9_]{2,19}$'
      or coalesce(args->>'side','') not in ('w','b')
      or jsonb_typeof(args->'seconds') is distinct from 'number'
      or args->>'seconds' not in ('0','180','300','600','900')
      or not coalesce(academy_custom119.valid_fen(args->>'fen'),false) then return invalid;end if;
   if not academy.consume('custom-invite119:'||actor,10,interval '10 minutes') then return busy;end if;
   -- Seat changes serialize only with other custom invitations and accepts.
   perform pg_advisory_xact_lock(119,119);
   select p.id,p.handle into peer,nickname from academy_custom119.friends(actor) p
     where lower(p.handle)=lower(args->>'handle');
   if peer is null then return unavailable;end if;
   secs:=(args->>'seconds')::int;
   t:=clock_timestamp();
   perform academy_custom119.expire(actor,peer,t);
   if exists(select from academy.custom119 x where actor in (x.host,x.guest) and peer in (x.host,x.guest)
     and x.status in ('active','pending')) then return '{"error":"conflict"}';end if;
   if academy_custom119.full_board(actor,peer)
     or (select count(*) from academy.custom119 where host=actor and status='pending')>=3
     or (select count(*) from academy.custom119 where guest=peer and status='pending')>=5 then return busy;end if;
   insert into academy.custom119(host,guest,host_side,fen,seconds,white_ms,black_ms,created_at,stamp)
     values(actor,peer,args->>'side',args->>'fen',secs,secs*1000,secs*1000,t,t) returning * into g;
   return academy_custom119.view_game(g,actor,nickname);
 end if;

 if coalesce(args->>'id','') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   or (op<>'read' and (jsonb_typeof(args->'version') is distinct from 'number' or args->>'version' !~ '^[1-9][0-9]{0,8}$'))
   or (op='move' and args-array['id','version','move','outcome','reason']<>'{}')
   or (op<>'move' and args-array['id','version']<>'{}') then return invalid;end if;
 key119:=(args->>'id')::uuid;
 if op='accept' then
   perform pg_advisory_xact_lock(119,119);
   select host into peer from academy.custom119 x where x.id=key119 and x.guest=actor;
   if peer is null then return unavailable;end if;
   perform academy_custom119.expire(actor,peer,clock_timestamp());
 end if;
 select * into g from academy.custom119 x where x.id=key119 and actor in (x.host,x.guest) for update;
 if not found then return unavailable;end if;
 peer:=case when actor=g.host then g.guest else g.host end;
 select p.handle into nickname from academy_custom119.friends(actor) p where p.id=peer;
 if nickname is null then return unavailable;end if;
 t:=clock_timestamp();
 current_state:=g.status;
 g:=academy_custom119.tick(g,t);
 if current_state<>g.status then
   -- A server timeout takes priority even if the edge move was in flight.
   null;
 elsif op='read' then
   return academy_custom119.view_game(g,actor,nickname);
 elsif (args->>'version')::int<>g.version then return '{"error":"stale"}';
 elsif op='accept' and actor=g.guest and g.status='pending' then
   if academy_custom119.full_board(actor,peer) then return busy;end if;
   g.status:='active';g.stamp:=t;
 elsif op='decline' and actor=g.guest and g.status='pending' then
   g.status:='declined';g.reason:='Declined';g.stamp:=t;
 elsif op='cancel' and actor=g.host and g.status='pending' then
   g.status:='cancelled';g.reason:='Cancelled';g.stamp:=t;
 elsif op in ('resign','move') and g.status='active' then
   side:=case when actor=g.host then g.host_side when g.host_side='w' then 'b' else 'w' end;
   g.stamp:=t;
   if op='resign' then
     g.status:='finished';g.result:=case when side='w' then '0-1' else '1-0' end;g.reason:='Resignation';
   else
     if side<>academy_custom119.turn_of(g) then return '{"error":"turn"}';end if;
     if coalesce(args->>'move','') !~ '^[a-h][1-8][a-h][1-8][qrbn]?$'
       or left(args->>'move',2)=substr(args->>'move',3,2)
       or (victor is null)<>(why is null) then return invalid;end if;
     if victor is not null then
       if not ((why='Checkmate' and victor=(case when side='w' then '1-0' else '0-1' end))
         or (victor='1/2-1/2' and why in ('Stalemate','Threefold repetition','Insufficient material','Fifty moves')))
         then return invalid;end if;
       g.status:='finished';g.result:=victor;g.reason:=why;
     elsif cardinality(g.moves)>=599 then
       g.status:='finished';g.result:='1/2-1/2';g.reason:='Move limit';
     end if;
     g.moves:=array_append(g.moves,args->>'move');
   end if;
 else
   return '{"error":"state"}';
 end if;
 update academy.custom119 set status=g.status,version=g.version+1,moves=g.moves,
   reason=g.reason,result=g.result,stamp=g.stamp,white_ms=g.white_ms,black_ms=g.black_ms
 where id=g.id and version=g.version returning * into strict g;
 return academy_custom119.view_game(g,actor,nickname);
end $$;

-- No role can supply an actor to the read API. Require an unexpired, still
-- present session so a revoked JWT cannot poll a private position.
create function academy_custom119.read_member(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or op is null or op not in ('list','read')
   or not exists(select from auth.sessions s where s.user_id=uid
      and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>clock_timestamp()))
   then raise insufficient_privilege;end if;
 if not academy.consume('custom-read119:'||uid,120,interval '1 minute') then return '{"error":"limit"}';end if;
 return academy_custom119.play('u:'||uid,op,args);
end $$;
create function academy_custom119.service_play(actor text,op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if actor is null or actor !~ '^u:[0-9a-f-]{36}$' then return '{"error":"unavailable"}';end if;
 if not academy.consume('custom-service119:'||actor,120,interval '1 minute') then return '{"error":"limit"}';end if;
 return academy_custom119.play(actor,op,args);
end $$;
revoke all on all functions in schema academy_custom119 from public,anon,authenticated,service_role;
grant usage on schema academy_custom119 to authenticated,service_role;
grant execute on function academy_custom119.read_member(text,jsonb) to authenticated;
grant execute on function academy_custom119.service_play(text,text,jsonb) to service_role;
create function public.academy_custom119(actor text,op text,args jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select academy_custom119.service_play(actor,op,args)
$$;
create function public.academy_custom_read119(op text,args jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select academy_custom119.read_member(op,args)
$$;
revoke all on function public.academy_custom119(text,text,jsonb),public.academy_custom_read119(text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.academy_custom119(text,text,jsonb) to service_role;
grant execute on function public.academy_custom_read119(text,jsonb) to authenticated;

-- Invitation pushes use only the private reference. No board or move data is
-- copied to a notification. Existing game and non-game types delegate unchanged.
create function academy_push.custom_invite119() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 perform academy_push.emit('challenge',new.guest,new.host,'custom:'||new.id,'custom:'||new.id,86400);
 return null;
exception when others then
 raise warning 'Academy custom invitation notification skipped (%)',sqlstate;
 return null;
end $$;
revoke all on function academy_push.custom_invite119() from public,anon,authenticated,service_role;
create trigger custom_invite119 after insert on academy.custom119
 for each row when (new.status='pending') execute function academy_push.custom_invite119();

alter function academy_push.current118(text,text,text,text,text) rename to current_legacy118;
create function academy_push.current118(kind text,player text,actor text,ref text,dedupe text) returns boolean
language plpgsql stable security invoker set search_path='' as $$
begin
 if $1='challenge' and $4 like 'custom:%' then
   return $4=$5 and exists(
     select from academy.custom119 g where g.id=substr($4,8)::uuid
       and g.host=$3 and g.guest=$2 and g.status='pending'
       and g.created_at>now()-interval '24 hours'
       and exists(select from academy_custom119.friends($2) p where p.id=$3));
 end if;
 return academy_push.current_legacy118($1,$2,$3,$4,$5);
exception when invalid_text_representation then return false;
end $$;
revoke all on function academy_push.current118(text,text,text,text,text),
  academy_push.current_legacy118(text,text,text,text,text) from public,anon,authenticated,service_role;
