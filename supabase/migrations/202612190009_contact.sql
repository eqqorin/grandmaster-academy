-- The Edge function authenticates an account or hashes the tab's existing guest key.
-- The public RPC is executable only by that server. Never broadcast chat payloads.
create table academy.chat_rooms (
 game uuid primary key references academy.games(id) on delete cascade,
 white_ok boolean not null default false,
 black_ok boolean not null default false,
 closed boolean not null default false
);
create table academy.chat_lines (
 game uuid references academy.chat_rooms(game) on delete cascade,
 sender_white boolean not null, nonce uuid not null,
 body text not null check(char_length(body) between 1 and 280),
 sent timestamptz not null default clock_timestamp(),
 primary key(game,sender_white,nonce)
);
create index chat_by_time on academy.chat_lines(game,sent desc);
create index chat_expiry on academy.chat_lines(sent);
create table academy.tickets (
 id uuid primary key default gen_random_uuid(),
 owner_key text not null, nonce uuid not null, unique(owner_key,nonce),
 topic text not null check(topic in ('suggestion','bug','help','chat')),
 body text not null check(char_length(body) between 1 and 1000),
 game uuid, reported_white boolean,
 created timestamptz not null default now(),
 reply text check(char_length(reply)<=1000), resolved timestamptz
);
create index ticket_inbox on academy.tickets(resolved,created);
alter table academy.chat_rooms enable row level security;
alter table academy.chat_lines enable row level security;
alter table academy.tickets enable row level security;
revoke all on academy.chat_rooms,academy.chat_lines,academy.tickets from public,anon,authenticated;

create function public.academy_contact(actor text, network_key text, task text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 sender_key text:=encode(sha256(convert_to('support-v1:'||actor,'UTF8')),'hex');
 target uuid:=(payload->>'id')::uuid;
 token uuid:=(payload->>'nonce')::uuid;
 msg text:=btrim(regexp_replace(coalesce(payload->>'body',''),'[[:cntrl:]]',' ','g'));
 topic_in text:=payload->>'topic';
 room academy.chat_rooms; g academy.games; as_white boolean;
 state text; items jsonb:='[]'::jsonb; receipt uuid;
begin
 if actor is null or actor !~ '^(u:[0-9a-f-]{36}|g:[0-9a-f]{64})$' or network_key is null or network_key !~ '^[0-9a-f]{64}$'
 then raise exception 'Access denied'; end if;

 if task in ('inbox','resolve') then
   if not exists(select from academy.dashboard_admins a join auth.users u on u.id=a.user_id
      where 'u:'||u.id::text=actor and u.email_confirmed_at is not null)
   then raise exception 'Access denied'; end if;
   if task='resolve' then
     if length(msg)>1000 then raise exception 'Invalid message'; end if;
     update academy.tickets set reply=nullif(msg,''),resolved=now() where id=target and resolved is null;
     if not found then raise exception 'Ticket unavailable'; end if;
   end if;
   select coalesce(jsonb_agg(to_jsonb(t) order by created),'[]') into items from (
     select id,created,topic,body,game,reported_white from academy.tickets
     where resolved is null order by created limit 40) t;
   return jsonb_build_object('items',items);
 elsif task='my_tickets' then
   select coalesce(jsonb_agg(to_jsonb(t) order by created desc),'[]') into items from (
     select id,created,topic,case when topic='chat' then 'Chat report' else body end as body,reply,resolved
     from academy.tickets where owner_key=sender_key order by created desc limit 20) t;
   return jsonb_build_object('items',items);
 elsif task='submit' then
   if token is null or topic_in is null or topic_in not in ('bug','suggestion','help') or length(msg) not between 5 and 1000 then raise exception 'Invalid message'; end if;
   select id into receipt from academy.tickets where owner_key=sender_key and nonce=token;
   if not found then
     if not academy.consume('ticket:'||sender_key,5,interval '1 hour') or
        not academy.consume('ticket-ip:'||network_key,30,interval '1 hour') then raise exception 'Please try again later'; end if;
     insert into academy.tickets(owner_key,nonce,topic,body) values(sender_key,token,topic_in,msg)
       on conflict(owner_key,nonce) do update set nonce=excluded.nonce returning id into receipt;
   end if;
   return jsonb_build_object('id',receipt);
 end if;

 if task is null or task not in ('chat_read','chat_ask','chat_accept','chat_close','chat_send','chat_report')
 then raise exception 'Access denied'; end if;
 -- Reject spectators, unseated players, invitations and attempts to reuse a different match.
 select * into g from academy.games where id=target and b is not null and actor in (w,b);
 if not found then raise exception 'Access denied'; end if;
 as_white:=g.w=actor;
 if task<>'chat_read' then
   perform pg_advisory_xact_lock(hashtextextended(target::text,658));
   select * into strict g from academy.games where id=target and actor in(w,b) for share;
 end if;
 select * into room from academy.chat_rooms where game=target;
 if room.closed then return '{"state":"closed","items":[]}'; end if;
 if g.result is not null and (g.stamp<now()-interval '24 hours' or not coalesce(room.white_ok and room.black_ok,false))
 then return '{"state":"closed","items":[]}'; end if;
 if task in ('chat_ask','chat_accept','chat_send') and g.result is not null then raise exception 'Chat unavailable'; end if;
 if task='chat_ask' and room.game is null then
   insert into academy.chat_rooms(game,white_ok,black_ok) values(target,as_white,not as_white) returning * into room;
 elsif task='chat_accept' then
   if not coalesce(case when as_white then room.black_ok else room.white_ok end,false) then raise exception 'Chat unavailable';end if;
   update academy.chat_rooms set white_ok=true,black_ok=true where game=target returning * into room;
 elsif task='chat_send' then
   if not coalesce(room.white_ok and room.black_ok,false) then raise exception 'Chat unavailable';end if;
   if token is null or length(msg) not between 1 and 280 then raise exception 'Invalid message';end if;
   if not exists(select from academy.chat_lines where game=target and sender_white=as_white and nonce=token) then
     if not academy.consume('chat:'||sender_key,15,interval '1 minute') then raise exception 'Please try again later';end if;
     insert into academy.chat_lines(game,sender_white,nonce,body) values(target,as_white,token,msg);
   end if;
 elsif task='chat_report' then
   if not coalesce(room.white_ok and room.black_ok,false) then raise exception 'Chat unavailable'; end if;
   -- Capture the stored opponent message, never a client-supplied quote.
   insert into academy.tickets(owner_key,nonce,topic,body,game,reported_white)
   select sender_key,gen_random_uuid(),'chat',body,target,sender_white from academy.chat_lines
   where game=target and sender_white<>as_white and nonce=token and sent>now()-interval '24 hours'
   returning id into receipt;
   if not found then raise exception 'Chat unavailable';end if;
 end if;
 if task in ('chat_close','chat_report') then
   insert into academy.chat_rooms(game,closed) values(target,true) on conflict(game) do update set closed=true;
   delete from academy.chat_lines where game=target;
   return jsonb_build_object('state','closed','items',items,'id',receipt);
 end if;
 state:=case when room.game is null then 'off' when room.white_ok and room.black_ok then
   case when g.result is null then 'open' else 'ended' end
   when (as_white and room.white_ok) or (not as_white and room.black_ok) then 'pending' else 'invited' end;
 if state in ('open','ended') then
   select coalesce(jsonb_agg(to_jsonb(t) order by sent),'[]') into items from (
    select sender_white=as_white as mine,nonce,body,sent from academy.chat_lines
    where game=target and sent>now()-interval '24 hours' order by sent desc limit 50) t;
 end if;
 return jsonb_build_object('state',state,'items',items);
end $$;
revoke all on function public.academy_contact(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_contact(text,text,text,jsonb) to service_role;

create function academy.clean_contact() returns void language plpgsql set search_path='' as $$
begin
 delete from academy.chat_lines where sent<=now()-interval '24 hours';
 delete from academy.chat_rooms c using academy.games g where c.game=g.id and g.result is not null and g.stamp<=now()-interval '24 hours';
 delete from academy.tickets where coalesce(resolved,created)<now()-interval '90 days';
end $$;
revoke all on function academy.clean_contact() from public,anon,authenticated;
