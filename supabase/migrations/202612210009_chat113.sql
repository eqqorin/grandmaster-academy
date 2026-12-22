-- All clients supply handles and opaque message references. Only the session
-- determines the reader/sender. The version 112 API stays available to old tabs.
create function academy.chat113(op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); actor text:='u:'||uid::text;
 target text; peer_info jsonb; answer jsonb; entries jsonb; key113 uuid; rid uuid;
 channel text:=coalesce(payload->>'room','global'); reaction text:=payload->>'emoji';
 current_emoji text; isdm boolean:=op='react_dm'; silenced boolean; typing_now boolean;
 gamepos text:=payload->>'ref'; n bigint; newest uuid;
begin
 if uid is null or public.academy_membership()->>'handle' is null or not exists(
    select from auth.users u where u.id=uid and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
    and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())) then raise exception 'Sign in required';end if;
 if op is null or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>5000 then return '{"error":"invalid"}';end if;
 if not academy.consume('social113:'||actor,180,interval '1 minute') then return '{"error":"slow"}';end if;
 if op in ('games','game','challenge') then return academy.chat112(op,payload);end if;

 if op='muted' then
   return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object('handle',p.handle) order by p.handle)
     from academy.mutes113 m join academy.players p on p.id=m.peer where m.owner_id=actor and not academy.blocked_pair(actor,p.id)),'[]'));
 end if;
 if op in ('person','mute','typing','thread','dm','report_dm','react_dm') then
   select id into target from academy.players where lower(handle)=lower(payload->>'handle');
   if target is null or (target=actor and op<>'person') then return '{"error":"unavailable"}'; end if;
   if op not in ('person','mute') then
     perform pg_advisory_xact_lock(hashtextextended(least(actor,target)||greatest(actor,target),661));
   end if;
   peer_info:=academy.person113(actor,target,op='person');
   if peer_info is null then return '{"error":"unavailable"}';end if;
   if op='person' then return peer_info; end if;
   if op='mute' then
     if jsonb_typeof(payload->'muted') is distinct from 'boolean' then return '{"error":"invalid"}';end if;
     if (payload->>'muted')::boolean then
       insert into academy.mutes113(owner_id,peer) values(actor,target) on conflict do nothing;
     else delete from academy.mutes113 where owner_id=actor and peer=target;end if;
     return jsonb_build_object('muted',payload->'muted');
   end if;
   if not (peer_info->>'friend')::boolean then return '{"error":"unavailable"}';end if;
   if op='typing' then
     if jsonb_typeof(payload->'active') is distinct from 'boolean' then return '{"error":"invalid"}';end if;
     if (payload->>'active')::boolean then
        insert into academy.typing113(sender,recipient,until_at) values(actor,target,clock_timestamp()+interval '7 seconds')
        on conflict(sender,recipient) do update set until_at=excluded.until_at;
     else delete from academy.typing113 where sender=actor and recipient=target;end if;
     return '{"ok":true}';
   end if;
 end if;
 if op in ('react_dm','react_lobby') then
   if reaction is null or reaction not in ('👍','❤️','😂','🔥','♟️')
     or coalesce(payload->>'id','') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
     then return '{"error":"invalid"}';end if;
   key113:=(payload->>'id')::uuid;
   if not academy.consume('emoji113:'||actor,45,interval '1 minute') then return '{"error":"slow"}';end if;
   if isdm then
     if not exists(select from academy.dm112 d where d.id=key113 and not d.reported and
        ((d.sender=actor and d.recipient=target) or (d.sender=target and d.recipient=actor))) then return '{"error":"unavailable"}';end if;
   else
     if not exists(select from academy.lobby_lines96 l left join academy.room_lines113 r on r.id=l.id
       where l.id=key113 and l.sent>now()-interval '24 hours' and coalesce(r.room,'global')=channel
       and coalesce(r.body,l.body) is not null and not academy.blocked_pair(actor,l.author)
       and not exists(select from academy.mutes113 m where m.owner_id=actor and m.peer=l.author)
       and not exists(select from academy.tickets t where t.owner_key=encode(sha256(convert_to('support-v1:'||actor,'UTF8')),'hex')
          and t.nonce=key113 and t.topic='chat')) then return '{"error":"unavailable"}';end if;
   end if;
   perform pg_advisory_xact_lock(hashtextextended(actor||key113::text,113));
   delete from academy.reactions113 r where r.actor_id=actor and
       ((isdm and r.dm=key113) or (not isdm and r.post=key113)) returning r.emoji into current_emoji;
   if current_emoji is distinct from reaction then
     insert into academy.reactions113(actor_id,dm,post,emoji)
       values(actor,case when isdm then key113 end,case when not isdm then key113 end,reaction);
   end if;
 end if;

 if op in ('lobby','post','remove','report','pin','unpin','react_lobby') then
   answer:=academy.lobby113(case when op='react_lobby' then 'lobby' else op end,payload);
   if answer ? 'error' then return answer;end if;
   with people as materialized (
     select p.handle,academy.person113(actor,p.id) as info from
       (select distinct val->>'handle' as h from jsonb_array_elements(answer->'items') val) names
       join academy.players p on lower(p.handle)=lower(names.h)
   )
   select coalesce(jsonb_agg(i.item||jsonb_build_object('avatar',p.info->'avatar','status',p.info->'status',
     'game',p.info->'game','reactions',academy.reaction_list113(actor,null,(i.item->>'id')::uuid)) order by i.ord),'[]')
     into entries from jsonb_array_elements(answer->'items') with ordinality i(item,ord)
     join people p on p.handle=i.item->>'handle';
   return answer||jsonb_build_object('items',entries);
 elsif op in ('thread','dm','report_dm','react_dm') then
   if op='dm' and payload->>'kind'='position' then
      if not coalesce(academy.position113(gamepos),false) or coalesce(payload->>'nonce','') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
        then return '{"error":"invalid"}'; end if;
      rid:=(payload->>'nonce')::uuid;
      if not exists(select from academy.dm112 d where d.sender=actor and d.nonce=rid) then
        if not academy.consume('dm112:'||actor,30,interval '1 minute') then return '{"error":"slow"}';end if;
        insert into academy.dm112(sender,recipient,nonce,kind,ref,body)
          values(actor,target,rid,'position',gamepos,'Chess position') on conflict(sender,nonce) do nothing;
      end if;
      answer:=academy.chat112('thread',payload);
   else
      answer:=academy.chat112(case when op='react_dm' then 'thread' else op end,payload);
   end if;
   if answer ? 'error' then return answer;end if;
   if op='dm' then delete from academy.typing113 where sender=actor and recipient=target;end if;
   typing_now:=not (peer_info->>'muted')::boolean and exists(
     select from academy.typing113 t where t.sender=target and t.recipient=actor and t.until_at>clock_timestamp()
       and not exists(select from academy.mutes113 where owner_id=target and peer=actor));
   select coalesce(jsonb_agg(i.item||jsonb_build_object('read',d.read_at is not null,
     'reactions',academy.reaction_list113(actor,d.id,null)) order by i.ord),'[]') into entries
     from jsonb_array_elements(answer->'items') with ordinality i(item,ord)
     left join academy.dm112 d on d.id=nullif(i.item->>'id','welcome')::uuid;
   answer:=answer||peer_info||jsonb_build_object('typing',typing_now,'items',entries);
 elsif op='inbox' then
   answer:=academy.chat112(op,payload);
   if answer ? 'error' then return answer;end if;
   with cards as materialized (
      select i.item,i.ord,academy.person113(actor,p.id) as info
      from jsonb_array_elements(answer->'items') with ordinality i(item,ord)
      join academy.players p on lower(p.handle)=lower(i.item->>'handle')
   )
   select coalesce(jsonb_agg(item||info||jsonb_build_object('unread',case when (info->>'muted')::boolean then 0
      else (item->>'unread')::integer end) order by ord),'[]') into entries from cards where info is not null;
   answer:=jsonb_build_object('items',entries);
 elsif op='unread' then answer:='{}';
 else return '{"error":"invalid"}';end if;
 select count(*),(array_agg(d.id order by d.sent desc,d.id desc))[1] into n,newest
    from academy.dm112 d where d.recipient=actor and not d.reported and d.read_at is null
    and not exists(select from academy.mutes113 where owner_id=actor and peer=d.sender)
    and not academy.blocked_pair(actor,d.sender);
 return answer||jsonb_build_object('unread',n,'latest',newest);
end $$;
revoke all on function academy.chat113(text,jsonb) from public,anon;
grant execute on function academy.chat113(text,jsonb) to authenticated;
create function public.academy_chat113(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select academy.chat113(op,payload)$$;
revoke all on function public.academy_chat113(text,jsonb) from public,anon;
grant execute on function public.academy_chat113(text,jsonb) to authenticated;
