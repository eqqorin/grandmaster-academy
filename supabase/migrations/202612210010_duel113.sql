-- Private, asynchronous puzzle duels. One puzzle snapshot and one server-timed
-- attempt per participant. Ending the friendship deletes the parent DM.
create table academy.duels113 (
  id uuid primary key references academy.dm112(id) on delete cascade,
  fen text not null,
  line text[] not null check(cardinality(line) between 1 and 9 and cardinality(line)%2=1)
);
create table academy.duel_runs113 (
  duel uuid not null references academy.duels113(id) on delete cascade,
  player text not null references academy.players(id) on delete cascade,
  started timestamptz not null default clock_timestamp(),
  ply integer not null default 0 check(ply between 0 and 9),
  failed boolean not null default false,
  ms integer check(ms between 1 and 30000),
  primary key(duel,player)
);
alter table academy.duels113 enable row level security;
alter table academy.duel_runs113 enable row level security;
revoke all on academy.duels113,academy.duel_runs113 from public,anon,authenticated;

create function academy.duel113(op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  actor text:='u:'||uid::text;
  other text;
  friend_name text;
  target uuid;
  tok uuid;
  x academy.duels113;
  run academy.duel_runs113;
  t timestamptz;
  mine jsonb;
  theirs jsonb;
  winner text:='pending';
  day113 date:=(now() at time zone 'America/Los_Angeles')::date;
begin
  if uid is null or not exists (
    select from auth.users u join academy.players p on p.id=actor
    where u.id=uid and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
      and p.handle is not null
  ) then raise exception 'Verified player required'; end if;
  if op is null or op not in ('create','open','start','move')
    or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>1024
    then return '{"error":"invalid"}'; end if;
  if not academy.consume('duel113:'||actor,60,interval '1 minute') then return '{"error":"slow"}'; end if;

  if op='create' then
    if coalesce(payload->>'nonce','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then return '{"error":"invalid"}'; end if;
    tok:=(payload->>'nonce')::uuid;
    select p.id into other from academy.players p where lower(p.handle)=lower(payload->>'handle');
  else
    if coalesce(payload->>'id','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then return '{"error":"invalid"}'; end if;
    target:=(payload->>'id')::uuid;
    select case when d.sender=actor then d.recipient else d.sender end into other
      from academy.dm112 d where d.id=target and d.kind='duel'
      and actor in (d.sender,d.recipient) and not d.reported;
  end if;
  if other is null or other=actor then return '{"error":"unavailable"}'; end if;
  -- Share the relationship lock with block, unfollow and direct messages.
  perform pg_advisory_xact_lock(hashtextextended(least(actor,other)||greatest(actor,other),661));
  select p.handle into friend_name from academy.players p join auth.users u on p.id='u:'||u.id::text
    where p.id=other and u.email_confirmed_at is not null and u.deleted_at is null
    and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
    and exists(select from academy.connections where src=actor and dst=other and not blocked)
    and exists(select from academy.connections where src=other and dst=actor and not blocked);
  if friend_name is null then return '{"error":"unavailable"}'; end if;

  if op='create' then
    select d.id into target from academy.dm112 d where d.sender=actor and d.nonce=tok
      and d.recipient=other and d.kind='duel';
    if target is not null then return jsonb_build_object('id',target); end if;
    if not academy.consume('duel-send113:'||actor,5,interval '5 minutes')
       or not academy.consume('dm112:'||actor,30,interval '1 minute')
       then return '{"error":"slow"}'; end if;
    -- Neither player selects or sees the puzzle before their own clock starts.
    -- Prefer a fresh position and avoid current ranked YouTube challenges.
    with recent as (
      select d.fen from academy.duels113 d join academy.dm112 m on m.id=d.id
        where (m.sender=actor and m.recipient=other) or (m.sender=other and m.recipient=actor)
        order by m.sent desc limit 12
    )
    select b.fen,b.line into x.fen,x.line from academy.rush_bank b
      where b.fen is not null and cardinality(b.line) between 1 and 9 and cardinality(b.line)%2=1
        and not exists(select from academy_shorts.posts s where s.day=day113 and s.fen=b.fen)
      order by b.fen in (select fen from recent),random() limit 1;
    if not found then return '{"error":"empty"}'; end if;
    target:=gen_random_uuid();
    insert into academy.dm112(id,sender,recipient,nonce,kind,ref,body)
      values(target,actor,other,tok,'duel',target::text,'Puzzle duel · Fastest solve wins')
      on conflict(sender,nonce) do nothing;
    if not found then return '{"error":"invalid"}'; end if;
    insert into academy.duels113(id,fen,line) values(target,x.fen,x.line);
    return jsonb_build_object('id',target);
  end if;

  select d.* into x from academy.duels113 d join academy.dm112 m on d.id=m.id
    where d.id=target and not m.reported and actor in(m.sender,m.recipient);
  if not found then return '{"error":"unavailable"}'; end if;
  if op='start' then
    insert into academy.duel_runs113(duel,player) values(target,actor) on conflict do nothing;
  elsif op='move' then
    if coalesce(payload->>'uci','') !~ '^[a-h][1-8][a-h][1-8][qrbn]?$'
      or coalesce(payload->>'ply','') !~ '^[02468]$' then return '{"error":"invalid"}'; end if;
    select r.* into run from academy.duel_runs113 r
      where r.duel=target and r.player=actor for update;
    if not found then return '{"error":"invalid"}'; end if;
    t:=clock_timestamp();
    -- Duplicate requests for an accepted ply can only read the new state.
    if run.ms is null and not run.failed and run.ply=(payload->>'ply')::int
      and t<run.started+interval '30 seconds' then
      if (payload->>'uci') is distinct from x.line[run.ply+1] then
        run.failed:=true;
      elsif run.ply+1=cardinality(x.line) then
        run.ms:=greatest(1,ceil(extract(epoch from t-run.started)*1000)::int);
        run.ply:=run.ply+1;
      else
        run.ply:=run.ply+2;
      end if;
      update academy.duel_runs113 set ply=run.ply,failed=run.failed,ms=run.ms
        where duel=target and player=actor;
    end if;
  end if;

  t:=clock_timestamp();
  with results as (
    select a.player, jsonb_strip_nulls(jsonb_build_object(
      'state',case when r.started is null then 'ready' when r.ms is not null then 'solved'
        when r.failed then 'missed' when t>=r.started+interval '30 seconds' then 'expired'
        else 'playing' end,'ms',r.ms)) as score
    from (values(actor),(other)) a(player)
    left join academy.duel_runs113 r on r.player=a.player and r.duel=target
  )
  select a.score,b.score into mine,theirs from results a cross join results b
    where a.player=actor and b.player=other;
  if mine->>'state'='playing' then
    select r.* into run from academy.duel_runs113 r where r.duel=target and r.player=actor;
    mine:=mine||jsonb_build_object('fen',x.fen,'moves',x.line[1:run.ply],
      'remaining',ceil(extract(epoch from run.started+interval '30 seconds'-t)*1000)::int);
  end if;
  if mine->>'state' not in ('ready','playing') and theirs->>'state' not in ('ready','playing') then
    winner:=case
      when not (mine ? 'ms') and not (theirs ? 'ms') then 'none'
      when mine->>'ms'=theirs->>'ms' then 'draw'
      when not (theirs ? 'ms') or (mine->>'ms')::int<(theirs->>'ms')::int then 'me'
      else 'friend' end;
  end if;
  return jsonb_build_object('id',target,'handle',friend_name,'me',mine,'friend',theirs,'winner',winner);
end $$;
revoke all on function academy.duel113(text,jsonb) from public,anon;
grant execute on function academy.duel113(text,jsonb) to authenticated;
create function public.academy_duel113(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select academy.duel113(op,payload) $$;
revoke all on function public.academy_duel113(text,jsonb) from public,anon;
grant execute on function public.academy_duel113(text,jsonb) to authenticated;
