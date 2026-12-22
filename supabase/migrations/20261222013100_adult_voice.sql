-- Only the trusted hosted-check function may reserve, bind or complete an
-- adult ID check. No birth dates, names, images, raw results or links.
create table academy.adult_checks131 (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null check (provider = 'didit'),
  reference uuid not null unique,
  session_id uuid unique,
  status text not null check (status in ('pending','verified','failed','revoked')),
  started_at timestamptz not null,
  previous_start timestamptz,
  third_start timestamptz,
  changed_at timestamptz not null,
  expires_at timestamptz not null,
  check (status = 'pending' or session_id is not null)
);
alter table academy.adult_checks131 enable row level security;
revoke all on academy.adult_checks131 from public, anon, authenticated, service_role;

-- Remove the invitation and any offer or answer on loss or replacement of
-- a grant. A later successful check always requires new mutual consent.
create function academy.clear_voice131() returns trigger
language plpgsql set search_path='' as $$
begin
  delete from academy.voice96 v using academy.games g
    where g.id=v.game and not v.closed and ('u:'||old.user_id::text) in (g.w,g.b);
  return null;
end $$;
revoke all on function academy.clear_voice131() from public, anon, authenticated, service_role;
create trigger reset_voice131 after update on academy.adult_checks131
  for each row when (old.status='verified' and
    (new.status<>'verified' or new.reference is distinct from old.reference))
  execute function academy.clear_voice131();

create function public.academy_id_begin131(p_user uuid, p_provider text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  prev academy.adult_checks131;
  stamp timestamptz;
  ref uuid:=gen_random_uuid();
begin
  if p_provider is distinct from 'didit' or not exists (
    select 1 from auth.users u join academy.players p on p.id='u:'||u.id::text
    where u.id=p_user and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until<=clock_timestamp())
  ) then return '{"ok":false,"error":"unavailable"}'; end if;

  -- Serialize retries, including the very first reservation for this user.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,131));
  select * into prev from academy.adult_checks131 where user_id=p_user for update;
  stamp:=clock_timestamp();
  if prev.status='verified' and prev.expires_at>stamp then
    return '{"ok":false,"error":"verified"}';
  end if;
  if prev.started_at>stamp-interval '30 seconds' or prev.third_start>stamp-interval '1 hour' then
    return '{"ok":false,"error":"slow"}';
  end if;
  -- One atomic counter per UTC calendar month, independent of user deletion.
  -- Count reservations even on provider failures. No refunds or parallel overshoot.
  if not academy.consume('adult131/'||to_char(stamp at time zone 'UTC','YYYY-MM'),25,interval '32 days') then
    return '{"ok":false,"error":"quota"}';
  end if;
  insert into academy.adult_checks131 as c
    (user_id,provider,reference,status,started_at,changed_at,expires_at)
  values (p_user,p_provider,ref,'pending',stamp,stamp,stamp+interval '24 hours')
  on conflict(user_id) do update set
    provider=excluded.provider, reference=excluded.reference, session_id=null, status='pending',
    started_at=stamp, previous_start=c.started_at, third_start=c.previous_start,
    changed_at=stamp, expires_at=excluded.expires_at;
  return jsonb_build_object('ok',true,'reference',ref);
end $$;

create function public.academy_id_bind131(p_user uuid,p_reference uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  update academy.adult_checks131
    set session_id=p_session, changed_at=case when session_id is null then clock_timestamp() else changed_at end
    where user_id=p_user and reference=p_reference and p_session is not null
      and status='pending' and expires_at>clock_timestamp()
      and (session_id is null or session_id=p_session);
  return jsonb_build_object('ok',found);
exception when unique_violation then
  return '{"ok":false}';
end $$;

create function public.academy_id_finish131(p_user uuid,p_reference uuid,p_session uuid,p_status text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  item academy.adult_checks131;
  stamp timestamptz;
begin
  if p_status is null or p_status not in ('verified','failed','revoked') then
    return '{"ok":false}';
  end if;
  select * into item from academy.adult_checks131
    where user_id=p_user and reference=p_reference and session_id=p_session for update;
  stamp:=clock_timestamp();
  if item.user_id is null or item.expires_at<=stamp then return '{"ok":false}'; end if;
  -- Replayed final decisions never extend a grant or revive a rejected check.
  if item.status=p_status then return '{"ok":true}'; end if;
  if item.status<>'pending' and not (item.status='verified' and p_status='revoked') then
    return '{"ok":false}';
  end if;
  update academy.adult_checks131 set status=p_status, changed_at=stamp,
    expires_at=case when p_status='verified' then stamp+interval '365 days' else expires_at end
    where user_id=p_user;
  return '{"ok":true}';
end $$;

create function public.academy_id_get131(p_user uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'status', case
      when c.status is null then 'none'
      when c.status in ('pending','verified') and c.expires_at<=statement_timestamp() then 'expired'
      else c.status end,
    'reference',c.reference,'session',c.session_id,'provider',c.provider,'expires',c.expires_at)
  from (select p_user as uid) who left join academy.adult_checks131 c on c.user_id=who.uid
$$;

revoke all on function public.academy_id_begin131(uuid,text), public.academy_id_bind131(uuid,uuid,uuid),
  public.academy_id_finish131(uuid,uuid,uuid,text), public.academy_id_get131(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.academy_id_begin131(uuid,text), public.academy_id_bind131(uuid,uuid,uuid),
  public.academy_id_finish131(uuid,uuid,uuid,text), public.academy_id_get131(uuid) to service_role;

-- Never reflect session IDs, provider metadata or another user's status to clients.
create function public.academy_id_status131() returns jsonb
language sql stable security definer set search_path='' as $$
  select case when data->>'status'='pending' and data->>'session' is null
    then '{"verified":false,"status":"none","expires":null}'::jsonb
    else jsonb_build_object('verified',data->>'status'='verified',
      'status',data->>'status','expires',data->'expires') end
  from (select public.academy_id_get131(auth.uid()) as data) mine
$$;
create function public.academy_id_badges131(handles text[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if public.academy_membership()->>'handle' is null or cardinality(handles)>100 then
    return '{}';
  end if;
  return (
    select coalesce(jsonb_object_agg(requested,coalesce(
      c.status='verified' and c.expires_at>statement_timestamp(),false)), '{}'::jsonb)
    from unnest(handles) requested
    join academy.players p on lower(p.handle)=lower(requested)
    left join academy.adult_checks131 c on c.user_id=substring(p.id from 3)::uuid
    where left(p.id,2)='u:' and requested ~ '^[a-zA-Z][a-zA-Z0-9_]{2,19}$'
  );
end $$;
revoke all on function public.academy_id_status131(),public.academy_id_badges131(text[])
  from public, anon, authenticated, service_role;
grant execute on function public.academy_id_status131(),public.academy_id_badges131(text[]) to authenticated;

-- Reinstall the existing 96 implementation with the check inside the shared
-- function, so both the public wrapper and direct calls enforce the same rule.
CREATE OR REPLACE FUNCTION academy.room96(task text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 uid uuid:=auth.uid();
 actor text:='u:'||uid::text;
 tick timestamptz:=statement_timestamp();
 tok uuid:=(payload->>'nonce')::uuid;
 target uuid:=(payload->>'id')::uuid;
 msg text;
 line academy.lobby_lines96;
 admin boolean;
 items jsonb;
 g academy.games;
 v academy.voice96;
 tab_id uuid;
 caller boolean;
 side_white boolean;
 peer text;
 state text;
 report_key text:=encode(sha256(convert_to('support-v1:'||actor,'UTF8')),'hex');
begin
 if uid is null or public.academy_membership()->>'handle' is null
    or not exists(select from auth.users u where u.id=uid and u.email_confirmed_at is not null
       and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=tick))
    or task is null or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>20000
 then raise exception 'Unavailable';end if;
 if not academy.consume('rooms96:'||actor,100,interval '1 minute') then return '{"error":"slow"}';end if;

 if task in ('lobby','send','remove','report') then
   admin:=exists(select from academy.dashboard_admins where user_id=uid);
   if task='send' then
     msg:=btrim(regexp_replace(coalesce(payload->>'body',''),U&'[[:cntrl:]\202A-\202E\2066-\2069]',' ','g'));
     if tok is null or length(msg) not between 1 and 280 then raise exception 'Invalid message';end if;
     perform pg_advisory_xact_lock(hashtextextended(actor,9601));
     if not exists(select from academy.lobby_lines96 where author=actor and nonce=tok) then
       if not academy.consume('send96:'||actor,10,interval '1 minute') or
          exists(select from academy.lobby_lines96 where author=actor and sent>tick-interval '2 seconds')
       then return '{"error":"slow"}';end if;
       insert into academy.lobby_lines96(author,nonce,body) values(actor,tok,msg);
     end if;
   elsif task in ('remove','report') then
     select * into line from academy.lobby_lines96 l where l.id=target and l.sent>tick-interval '24 hours'
       and l.body is not null and (admin or not academy.blocked_pair(actor,l.author)) for update;
     if not found then raise exception 'Unavailable';end if;
     if task='remove' then
       if not admin and line.author<>actor then raise exception 'Unavailable';end if;
       -- Keep the nonce until expiry so a network retry cannot restore a removed post.
       update academy.lobby_lines96 set body=null where id=target;
     else
       if line.author=actor then raise exception 'Unavailable';end if;
       if not academy.consume('report96:'||actor,10,interval '1 hour') then return '{"error":"slow"}';end if;
       insert into academy.tickets(owner_key,nonce,topic,body)
       select report_key,target,'chat','Lobby · '||p.handle||' · '||line.sent::text||E'\n'||line.body
         from academy.players p where p.id=line.author on conflict(owner_key,nonce) do nothing;
     end if;
   end if;
   select coalesce(jsonb_agg(to_jsonb(t) order by t.sent,t.id),'[]') into items from (
     select l.id,p.handle,l.author=actor as mine,l.body,l.sent
       from academy.lobby_lines96 l join academy.players p on p.id=l.author
       where l.sent>tick-interval '24 hours' and l.body is not null and p.handle is not null
          and not academy.blocked_pair(actor,l.author)
          and not exists(select from academy.tickets r where r.owner_key=report_key and r.nonce=l.id and r.topic='chat')
       order by l.sent desc,l.id desc limit 40
   ) t;
   -- One shared quarter-hour prompt. No fake players, synthetic posts or scheduled writes.
   return jsonb_build_object('slot',floor(extract(epoch from tick)/900)::bigint,
      'admin',admin,'items',items);
 end if;

 if task not in ('status','ask','accept','decline','leave','offer','answer','flag') then raise exception 'Unavailable';end if;
 tab_id:=(payload->>'tab')::uuid;
 if tab_id is null or target is null then raise exception 'Unavailable';end if;
 select * into g from academy.games where id=target and actor in(w,b) and b is not null
    and w<>b and seconds<86400 and result is null for share;
 if not found then raise exception 'Unavailable';end if;
 side_white:=actor=g.w;
 peer:=case when side_white then g.b else g.w end;
 if not exists(select from auth.users u where 'u:'||u.id::text=peer and u.email_confirmed_at is not null
       and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=tick))
    or academy.blocked_pair(actor,peer) then return '{"state":"closed"}';end if;
 perform pg_advisory_xact_lock(hashtextextended(target::text,9602));
 -- After validating the seated opponent and serializing this game, take
 -- shared locks on BOTH grants in UUID order until this operation completes.
 -- Cleanup-only paths never send or return a session description.
 if task not in ('leave','decline','flag') then
   if (select count(*) from (
         select c.user_id,c.expires_at from academy.adult_checks131 c
         where c.user_id in (uid,substring(peer from 3)::uuid) and c.status='verified'
         order by c.user_id for share
       ) locked where locked.expires_at>clock_timestamp())<>2 then
     delete from academy.voice96 where game=target and not closed;
     return '{"state":"unverified"}';
   end if;
 end if;
 select * into v from academy.voice96 where game=target for update;
 if v.game is not null and not v.closed and
   ((v.other_tab is null and v.caller_seen<tick-interval '90 seconds') or
    (v.other_tab is not null and least(v.caller_seen,v.other_seen)<tick-interval '35 seconds')) then
    delete from academy.voice96 where game=target;
    v:=null;
 end if;
 if v.closed then return '{"state":"closed"}';end if;
 if task='ask' and v.game is null then
    if not academy.consume('voice96:'||actor,3,interval '2 minutes') then return '{"error":"slow"}';end if;
    insert into academy.voice96(game,caller_white,caller_tab) values(target,side_white,tab_id) returning * into v;
 end if;
 if v.game is null then
    if task='status' then return '{"state":"off"}';end if;
    raise exception 'Unavailable';
 end if;
 caller:=side_white=v.caller_white;
 if task not in ('status','ask') and v.call_id is distinct from (payload->>'call')::uuid then raise exception 'Expired';end if;
 if (caller and tab_id<>v.caller_tab) or (not caller and v.other_tab is not null and tab_id<>v.other_tab) then
   return '{"state":"elsewhere"}';
 end if;
 if task='accept' then
   if caller or v.other_tab is not null then raise exception 'Unavailable';end if;
   update academy.voice96 set other_tab=tab_id,caller_seen=tick,other_seen=tick where game=target returning * into v;
 elsif task in ('decline','flag') then
   if task='decline' and (caller or v.other_tab is not null) then raise exception 'Unavailable';end if;
   if task='flag' then
      if v.other_tab is null then raise exception 'Unavailable';end if;
      insert into academy.tickets(owner_key,nonce,topic,body,game,reported_white)
        values(report_key,v.call_id,'chat','Voice chat report · no audio recorded',target,not side_white);
   end if;
   update academy.voice96 set closed=true,offered=null,answered=null where game=target;
   return '{"state":"closed"}';
 elsif task='leave' then
   if not caller and v.other_tab is null then raise exception 'Unavailable';end if;
   delete from academy.voice96 where game=target;
   return '{"state":"off"}';
 elsif task in ('offer','answer') then
   msg:=payload->>'sdp';
   if v.other_tab is null or msg is null or length(msg) not between 32 and 16000 or
      msg !~ '^v=0' or msg !~ E'\nm=audio ' or regexp_count(msg,E'\nm=')<>1 or
      (task='offer' and (not caller or v.offered is not null)) or
      (task='answer' and (caller or v.offered is null or v.answered is not null))
   then raise exception 'Invalid signal';end if;
   if caller then
     update academy.voice96 set offered=msg where game=target returning * into v;
   else
     update academy.voice96 set answered=msg,offered=null where game=target returning * into v;
   end if;
 end if;
 if v.other_tab is not null then
   if caller then
     update academy.voice96 set caller_seen=tick,answered=case when payload->>'received'='true' then null else answered end where game=target;
   else
     update academy.voice96 set other_seen=tick where game=target;
   end if;
 end if;
 state:=case when v.other_tab is not null then 'ready' when caller then 'pending' else 'invited' end;
 return jsonb_build_object('state',state,'call',v.call_id,'caller',caller,
   'sdp',case when state='ready' then case when caller then v.answered else v.offered end end);
end $function$;
-- Pending requests established before ID checks cannot carry forward.
-- Keep existing closed opt-outs intact.
delete from academy.voice96 where not closed;
