-- Only the existing, validated server writes produce events. Trigger functions
-- inherit the writing RPC's private role. Nothing here can be called by clients.
-- The outbox commits with the original action. Never wait for a network request.
create function academy_push.game118() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  daily boolean:=new.seconds>=86400;
  gid text:=new.id::text;
  ply integer:=cardinality(new.moves);
  recipient text;
  opponent text;
  lifetime integer;
begin
  if new.b is null then
    if tg_op='INSERT' and new.kind='queue' and new.reserved is null then
      perform academy_push.emit('search','*',new.w,gid,'search:'||gid,case when daily then 3600 else 120 end);
    elsif new.reserved is not null and (tg_op='INSERT' or old.reserved is distinct from new.reserved) then
      -- Direct invites reserve a seat in a second write. Rematches can
      -- reserve the seat on insert. Unaddressed friend links stay private.
      perform academy_push.emit('challenge',new.reserved,new.w,gid,'challenge:'||gid,case when daily then 86400 else 1800 end);
    end if;
  elsif tg_op='INSERT' or old.b is null then
    -- Pairing can swap colors and can match two players waiting offline.
    lifetime:=case when daily then 86400 else least(new.seconds,120) end;
    perform academy_push.emit('match',new.w,new.b,gid,'match:'||gid||':w',lifetime);
    perform academy_push.emit('match',new.b,new.w,gid,'match:'||gid||':b',lifetime);
  elsif daily and ply=cardinality(old.moves)+1 then
    recipient:=case when ply%2=0 then new.w else new.b end;
    opponent:=case when ply%2=0 then new.b else new.w end;
    perform academy_push.emit('turn',recipient,opponent,gid,'turn:'||gid||':'||ply,86400);
  end if;
  return null;
exception when others then
  raise warning 'Academy game notification skipped (%)',sqlstate;
  return null;
end $$;
revoke all on function academy_push.game118() from public,anon,authenticated;
create trigger game118 after insert or update of b,reserved,moves on academy.games
  for each row when (new.result is null) execute function academy_push.game118();

create function academy_push.notice118() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  member text;
  sender text;
  pacific date:=(now() at time zone 'America/Los_Angeles')::date;
begin
  case tg_table_name
    when 'connections' then
      -- Suppress the two automatic founder follows during account creation
      -- and a reciprocal follow that already made this pair friends.
      if pg_trigger_depth()=1 and not exists(select from academy.connections c
           where c.src=new.dst and c.dst=new.src and not c.blocked) then
        perform academy_push.emit('friend',new.dst,new.src,'','friend:'||new.src||':'||new.dst||':'||pacific,86400);
      end if;
    when 'dm112' then
      select handle into sender from academy.players where id=new.sender;
      perform academy_push.emit('dm',new.recipient,new.sender,coalesce(sender,''),'dm:'||new.id,86400);
    when 'tickets' then
      if tg_op='INSERT' then
        perform academy_push.emit('ticket','admin',null,'','ticket:'||new.id,86400);
      elsif old.resolved is null and new.resolved is not null then
        -- Same ownership test as academy_contact. No ticket text, reply,
        -- guest keys or email addresses ever enter notification storage.
        select d.player into member from academy_push.devices d
          where d.enabled and 'support'=any(d.topics)
            and encode(sha256(convert_to('support-v1:'||d.player,'UTF8')),'hex')=new.owner_key
          limit 1;
        if member is not null then
          perform academy_push.emit('support',member,null,'','support:'||new.id,86400);
        end if;
      end if;
    when 'applications' then
      perform academy_push.emit('application','admin',null,'','application:'||new.id,86400);
    when 'rewards' then
      if tg_op='INSERT' or old.stage is distinct from new.stage then
        perform academy_push.emit('test','admin',null,'','test:'||new.application_id,86400);
      end if;
    when 'posts' then
      if new.day=pacific then
        select 'u:'||p.uid into sender from academy_shorts.publisher p where p.singleton;
        -- Posting all three daily slots should produce a single notification.
        perform academy_push.emit('youtube','*',sender,'','youtube:'||pacific,43200);
      end if;
  end case;
  return null;
exception when others then
  raise warning 'Academy % notification skipped (%)',tg_table_name,sqlstate;
  return null;
end $$;
revoke all on function academy_push.notice118() from public,anon,authenticated;
create trigger follow118 after insert on academy.connections
  for each row when (not new.blocked) execute function academy_push.notice118();
create trigger dm118 after insert on academy.dm112
  for each row when (not new.reported and new.read_at is null) execute function academy_push.notice118();
create trigger support118 after insert or update of resolved on academy.tickets
  for each row execute function academy_push.notice118();
create trigger application118 after insert on academy_beta.applications
  for each row when (new.status='pending') execute function academy_push.notice118();
create trigger test118 after insert or update of stage on academy_beta.rewards
  for each row when (new.stage='review') execute function academy_push.notice118();
create trigger youtube118 after insert on academy_shorts.posts
  for each row execute function academy_push.notice118();

-- Keep the previous *completed* Weekly Cup table between cron runs. A new
-- subscriber's first observation or a new week sets the baseline. A tie is
-- never an overtake. Scoring here includes runs that expired offline.
create table academy_push.cup118(
  player text primary key references academy.players(id) on delete cascade,
  monday date not null, points bigint not null, place bigint not null
);
alter table academy_push.cup118 enable row level security;
revoke all on academy_push.cup118 from public,anon,authenticated;

create function academy_push.rankings118() returns void
language plpgsql security invoker set search_path='' as $$
declare
  first_day date:=date_trunc('week',now() at time zone 'America/Los_Angeles')::date;
  change record;
begin
  delete from academy_push.cup118 c where c.monday<>first_day;
  if not exists(select from academy_push.devices where enabled and 'overtaken'=any(topics)) then
    delete from academy_push.cup118;
    return;
  end if;
  for change in
    with scores as materialized (
      select s.player,s.points,s.place from academy.weekly_scores115(first_day,first_day+7) s
    ), saved as (
      insert into academy_push.cup118 as c(player,monday,points,place)
        select s.player,first_day,s.points,s.place from scores s
      on conflict(player) do update set points=excluded.points,place=excluded.place
        where (c.points,c.place) is distinct from (excluded.points,excluded.place)
    )
    select me.player,me.place,rival.player as rival
    from scores me
    join academy_push.cup118 prior on prior.player=me.player and prior.place<me.place
    cross join lateral (
      select s.player from scores s
      left join academy_push.cup118 old_score on old_score.player=s.player
      where s.points>me.points and coalesce(old_score.points,0)<=prior.points
        and not academy.blocked_pair(me.player,s.player)
      order by s.points desc,s.player limit 1
    ) rival
    where exists(select from academy_push.devices d where d.enabled
      and d.player=me.player and 'overtaken'=any(d.topics))
  loop
    perform academy_push.emit('overtaken',change.player,change.rival,'',
      'cup:'||first_day||':'||change.player||':'||change.place,7200);
  end loop;
end $$;
revoke all on function academy_push.rankings118() from public,anon,authenticated;

-- Same UTC weeks as the training report. A synchronised personal review must
-- actually exist. Ignore missing, malformed and sample-only progress.
create function academy_push.has_report118(member text, monday date) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists (
    select from public.academy_progress p
    cross join lateral jsonb_array_elements(case
      when jsonb_typeof(p.payload#>'{training85,memory85}')='array'
      then p.payload#>'{training85,memory85}' else '[]'::jsonb end) j(item)
    where p.owner=substr(member,3)::uuid
      and case when item->>'day' ~ '^[0-9]{1,5}$' then (item->>'day')::int end
        between monday-date '1970-01-01'-7 and monday-date '1970-01-01'-1
      and item->>'side' in ('w','b') and item->>'source' ~ '^[a-zA-Z0-9.]{1,60}$'
      and item#>>'{all,n}' ~ '^[1-9][0-9]*$'
      and jsonb_typeof(item#>'{all,score}')='number' and jsonb_typeof(item->'blunders')='number'
      and item->>'moves'<>'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'
  )
$$;
revoke all on function academy_push.has_report118(text,date) from public,anon,authenticated;

-- Pacific calendar matches login rewards. Short retry windows and stable
-- event keys tolerate delayed cron ticks without repeating a reminder.
create function academy_push.reminders118(tick timestamptz) returns void
language plpgsql security invoker set search_path='' as $$
declare
  local_tick timestamp:=tick at time zone 'America/Los_Angeles';
  today date:=local_tick::date;
  monday date:=date_trunc('week',tick at time zone 'UTC')::date;
  slot time:=local_tick::time;
  who text;
  event_row academy.event117;
begin
  -- Use confirmation time, like the Academy dashboard. No Auth trigger:
  -- registering must never depend on delivery or trigger permissions.
  if exists(select from academy_push.devices d join academy.dashboard_admins a on d.player='u:'||a.user_id
      where d.enabled and 'registration'=any(d.topics)) then
    for who in select u.id::text from auth.users u
      where u.email_confirmed_at>tick-interval '5 minutes' and u.email_confirmed_at<=tick
        and u.deleted_at is null and not coalesce(u.is_anonymous,false)
        and (u.banned_until is null or u.banned_until<=tick)
        and not exists(select from academy.dashboard_admins a where a.user_id=u.id)
    loop
      perform academy_push.emit('registration','admin',null,'','registration:'||who,86400);
    end loop;
  end if;
  if exists(select from academy_push.devices d where d.enabled and 'founder'=any(d.topics)) then
    select * into event_row from academy.event117 e
      where e.starts<=tick+interval '10 minutes' and e.starts>tick-interval '2 minutes' and e.ends>tick;
    if found then
      perform academy_push.emit('founder','*',event_row.host,'','founder:'||event_row.id,900);
    end if;
  end if;
  if slot>=time '09:00' and slot<time '09:05' then
    for who in select distinct d.player from academy_push.devices d
      left join academy.rewards115 r on r.player=d.player
      where d.enabled and 'chest'=any(d.topics) and (r.chest_day is null or r.chest_day<today)
    loop
      perform academy_push.emit('chest',who,null,'','chest:'||today||':'||who,21600);
    end loop;
  end if;
  if slot>=time '20:00' and slot<time '20:05' then
    for who in select distinct d.player from academy_push.devices d
      join academy.rewards115 r on r.player=d.player
      where d.enabled and 'streak'=any(d.topics) and r.last_day=today-1 and r.streak>0
    loop
      perform academy_push.emit('streak',who,null,'','streak:'||today||':'||who,10800);
    end loop;
  end if;
  if extract(isodow from today)=1 and slot>=time '10:00' and slot<time '10:05' then
    for who in select distinct d.player from academy_push.devices d
      where d.enabled and 'report'=any(d.topics) and academy_push.has_report118(d.player,monday)
    loop
      perform academy_push.emit('report',who,null,'','report:'||monday||':'||who,86400);
    end loop;
  end if;
end $$;
revoke all on function academy_push.reminders118(timestamptz) from public,anon,authenticated;

create or replace function academy_push.scheduled() returns void
language plpgsql security invoker set search_path='' as $$
begin
  if not exists(select from academy_push.devices where enabled) then return; end if;
  perform academy_push.reminders118(now());
  perform academy_push.rankings118();
end $$;
revoke all on function academy_push.scheduled() from public,anon,authenticated;

-- Re-read the committed state immediately before delivery. In particular, the
-- outbox may contain both an invite and its acceptance, or an already-read DM.
-- The dispatcher also checks device ownership, opt-ins, blocks and admin access.
create or replace function academy_push.current118(kind text,player text,actor text,ref text,dedupe text)
returns boolean language plpgsql stable security invoker set search_path='' as $$
declare
  pacific date:=(now() at time zone 'America/Los_Angeles')::date;
  week_start date:=date_trunc('week',now() at time zone 'America/Los_Angeles')::date;
  report_week date:=date_trunc('week',now() at time zone 'UTC')::date;
  game academy.games;
  whites_turn boolean;
begin
  if $1 in ('registration','application','test','ticket')
    and not exists(select from academy.dashboard_admins a where 'u:'||a.user_id=$2) then return false; end if;
  if $1 in ('search','challenge','match','turn') then
    select * into game from academy.games g where g.id=$4::uuid and g.result is null;
    if not found then return false; end if;
    if $1 in ('search','challenge') then
      return game.b is null and game.w=$3 and game.w<>$2 and
        (($1='search' and game.kind='queue' and game.reserved is null) or
         ($1='challenge' and game.reserved=$2)) and
        game.stamp>now()-case when game.seconds>=86400 then interval '7 days'
          when game.kind='queue' then interval '2 minutes' else interval '30 minutes' end;
    end if;
    if game.b is null or $2 not in (game.w,game.b) or
       $3 is distinct from (case when $2=game.w then game.b else game.w end) then return false; end if;
    whites_turn:=cardinality(game.moves)%2=0;
    return game.stamp+(case when whites_turn then game.white_ms else game.black_ms end)*interval '1 millisecond'>now()
      and ($1='match' or (game.seconds>=86400 and whites_turn=($2=game.w)
        and $5='turn:'||game.id||':'||cardinality(game.moves)));
  end if;
  case $1
    when 'dm' then
      return exists(select from academy.dm112 d where d.id=split_part($5,':',2)::uuid
        and d.sender=$3 and d.recipient=$2 and d.read_at is null and not d.reported)
        and not exists(select from academy.mutes113 m where m.owner_id=$2 and m.peer=$3);
    when 'friend' then
      return exists(select from academy.connections c where c.src=$3 and c.dst=$2 and not c.blocked)
        and not exists(select from academy.connections c where c.src=$2 and c.dst=$3);
    when 'support' then
      return exists(select from academy.tickets t where t.id=split_part($5,':',2)::uuid
        and t.owner_key=encode(sha256(convert_to('support-v1:'||$2,'UTF8')),'hex') and t.resolved is not null);
    when 'ticket' then
      return exists(select from academy.tickets t where t.id=split_part($5,':',2)::uuid and t.resolved is null);
    when 'registration' then
      return exists(select from auth.users u where u.id=split_part($5,':',2)::uuid
        and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false));
    when 'application' then
      return exists(select from academy_beta.applications a where a.id=split_part($5,':',2)::uuid
        and a.status='pending' and exists(select from academy_beta.cohort c where c.availability<>'full'));
    when 'test' then
      return exists(select from academy_beta.rewards r join academy_beta.applications a on r.application_id=a.id
        where a.id=split_part($5,':',2)::uuid and a.status='accepted' and r.stage='review');
    when 'founder' then
      return exists(select from academy.event117 e join academy.dashboard_admins a on e.host='u:'||a.user_id
        where e.host=$3 and e.id=split_part($5,':',2)::uuid and e.ends>now() and e.starts<=now()+interval '10 minutes');
    when 'youtube' then
      return $5='youtube:'||pacific and exists(select from academy_shorts.posts p
        where p.day=pacific and not exists(select from academy_shorts.runs r
          where r.day=p.day and r.slot=p.slot and 'u:'||r.uid=$2));
    when 'chest' then
      return $5='chest:'||pacific||':'||$2 and not exists(select from academy.rewards115 r
        where r.player=$2 and r.chest_day>=pacific);
    when 'streak' then
      return $5='streak:'||pacific||':'||$2 and exists(select from academy.rewards115 r
        where r.player=$2 and r.last_day=pacific-1 and r.streak>0);
    when 'report' then
      return $5='report:'||report_week||':'||$2 and academy_push.has_report118($2,report_week);
    when 'overtaken' then
      return exists(select from academy_push.cup118 c join academy_push.cup118 b on c.monday=b.monday
        where c.monday=week_start and c.player=$2 and b.player=$3 and b.points>c.points
          and $5='cup:'||c.monday||':'||$2||':'||c.place);
    when 'announcement' then return true;
    else return false;
  end case;
exception when invalid_text_representation then return false;
end $$;
revoke all on function academy_push.current118(text,text,text,text,text) from public,anon,authenticated;
