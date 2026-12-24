-- Apply atomically. Keep prior reports and records. Retire voice signaling,
-- identity-provider callbacks and direct badge lookups at the database boundary.
-- The Edge handler must also be retired to prevent new provider redirects.
revoke all on function
 public.academy_id_begin131(uuid,text), public.academy_id_bind131(uuid,uuid,uuid),
 public.academy_id_finish131(uuid,uuid,uuid,text), public.academy_id_get131(uuid),
 public.academy_id_status131(), public.academy_id_badges131(text[]),
 public.academy_room96(text,jsonb), academy.room96(text,jsonb)
 from public,anon,authenticated,service_role;

-- Preserve the original challenge transaction, replay lookup and mute controls.
-- Only these exact operations may reach the older multiplexed implementations.
-- In particular, short-circuit lobby posts, DMs, shared positions, typing and
-- reactions. Do not deliver older message previews from the inbox.
revoke all on function academy.chat112(text,jsonb), academy.chat113(text,jsonb),
 academy.lobby113(text,jsonb) from public,anon,authenticated,service_role;
create or replace function public.academy_chat112(op text,payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if op in ('challenge','games','game') then return academy.chat112(op,payload);end if;
 return '{"error":"unavailable","items":[],"unread":0}';
end $$;
create or replace function public.academy_chat113(op text,payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare viewer_id text:='u:'||auth.uid()::text;
begin
 if op='duels' then
  -- Invitation IDs only. Never return message text, positions or answers.
  -- All participant identity and activity checks use the signed-in account.
  if viewer_id is null or not gma_access.valid_user() or not exists(
   select from academy.players where id=viewer_id and handle is not null)
   then raise insufficient_privilege;end if;
  return jsonb_build_object('items',coalesce((
   select jsonb_agg(jsonb_build_object('id',q.id,'handle',q.handle,'mine',q.mine)
    order by q.sent desc,q.id desc)
   from (
    select m.id,p.handle,m.sender=viewer_id as mine,m.sent
    from academy.dm112 m join academy.duels113 d on d.id=m.id
    join academy.players p on p.id=case when m.sender=viewer_id then m.recipient else m.sender end
    join auth.users u on u.id=case when p.id ~ '^u:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      then substr(p.id,3)::uuid end
    where m.kind='duel' and not m.reported and viewer_id in (m.sender,m.recipient)
      and p.id<>viewer_id and p.handle is not null and u.email_confirmed_at is not null
      and u.deleted_at is null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until<=statement_timestamp())
      and exists(select from academy.connections c where c.src=viewer_id and c.dst=p.id and not c.blocked)
      and exists(select from academy.connections c where c.src=p.id and c.dst=viewer_id and not c.blocked)
      and not exists(select from academy.mutes113 x where (x.owner_id=viewer_id and x.peer=p.id)
          or (x.owner_id=p.id and x.peer=viewer_id))
    order by m.sent desc,m.id desc limit 20
   ) q
  ),'[]'::jsonb));
 end if;
 if op in ('challenge','games','game','person','mute','muted') then return academy.chat113(op,payload);end if;
 return '{"error":"unavailable","items":[],"unread":0}';
end $$;
revoke all on function public.academy_chat112(text,jsonb),public.academy_chat113(text,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.academy_chat112(text,jsonb),public.academy_chat113(text,jsonb) to authenticated;

-- academy-public authenticates the Bearer token with Auth and derives the
-- actor itself. This RPC is for that service only. Recheck both seats using
-- indexed account IDs. The existing 13+ profile gate stays intact. Match
-- participation also requires an explicit 13+ acknowledgment on the player
-- action. The topic marker is an attestation, never proof of age or identity.
create or replace function public.academy_contact(actor text,network_key text,task text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 gameid uuid; white_id text; black_id text; peer_id text;
 closed constant jsonb:='{"state":"closed","items":[]}';
begin
 -- Preserve support tickets, admin resolution and existing authorization.
 if task in ('inbox','resolve','my_tickets','submit') then
  return academy.academy_contact(actor,network_key,task,payload);
 end if;
 if task is null or task not in ('chat_read','chat_ask','chat_accept','chat_send','chat_close','chat_report')
   or actor is null or actor !~ '^u:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
   or jsonb_typeof(payload) is distinct from 'object' then return closed;end if;
 if task in ('chat_ask','chat_accept','chat_send') and payload->>'topic' is distinct from 'age13_265'
  then return closed;end if;
 gameid:=(payload->>'id')::uuid;
 if gameid is null then return closed;end if;
 if task<>'chat_read' then perform pg_advisory_xact_lock(hashtextextended(gameid::text,658));end if;
 select g.w,g.b into white_id,black_id from academy.games g
  where g.id=gameid and actor in(g.w,g.b) and g.w<>g.b;
 if not found then return closed;end if;
 peer_id:=case when actor=white_id then black_id else white_id end;
 if peer_id !~ '^u:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return closed;end if;

 -- Members can close a room or report a stored message if an opponent was
 -- just suspended or blocked. Such actions cannot read or send further text.
 if task not in ('chat_close','chat_report') then
  if (select count(*) from auth.users u join academy.players p on p.id='u:'||u.id::text
    where u.id in (substr(actor,3)::uuid,substr(peer_id,3)::uuid)
      and p.handle is not null and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until<=statement_timestamp()))<>2
    or academy.blocked_pair(white_id,black_id) then return closed;end if;
  if exists(select from academy.mutes113 where owner_id=actor and peer=peer_id)
   then return closed||'{"muted":true}'::jsonb;end if;
  if exists(select from academy.mutes113 where owner_id=peer_id and peer=actor)
   then return closed;end if;
 end if;
 -- The existing delegate enforces mutual acceptance, 280 characters, abuse
 -- limits, nonce idempotency, stored-message reporting and the 24h read cutoff.
 -- Inserts still pass through the chat_guard135 moderation trigger.
 return academy.academy_contact(actor,network_key,task,payload);
end $$;
revoke all on function public.academy_contact(text,text,text,jsonb),
 academy.academy_contact(text,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.academy_contact(text,text,text,jsonb) to service_role;
