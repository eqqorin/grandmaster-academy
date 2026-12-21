-- Private storage only. No Realtime publication or direct table grants.
create table academy.lobby_lines96 (
 id uuid primary key default gen_random_uuid(),
 author text not null references academy.players(id) on delete cascade,
 nonce uuid not null,
 body text check (char_length(body) between 1 and 280),
 sent timestamptz not null default statement_timestamp(),
 unique(author,nonce)
);
create index lobby_order96 on academy.lobby_lines96(sent desc,id desc);
create table academy.voice96 (
 game uuid primary key references academy.games(id) on delete cascade,
 call_id uuid not null default gen_random_uuid(),
 caller_white boolean not null,
 caller_tab uuid not null, other_tab uuid,
 caller_seen timestamptz not null default statement_timestamp(), other_seen timestamptz,
 offered text, answered text, closed boolean not null default false
);
alter table academy.lobby_lines96 enable row level security;
alter table academy.voice96 enable row level security;
revoke all on academy.lobby_lines96,academy.voice96 from public,anon,authenticated,service_role;

-- The same block list applies to text, the lobby and voice. Purge connection
-- descriptions when either player blocks, even if they unblock before polling.
create function academy.stop_voice96() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='games' then
    delete from academy.voice96 where game=new.id;
 elsif new.blocked then
    update academy.voice96 v set closed=true,offered=null,answered=null
    from academy.games g where v.game=g.id and ((g.w=new.src and g.b=new.dst) or (g.b=new.src and g.w=new.dst));
 end if;
 return new;
end $$;
revoke all on function academy.stop_voice96() from public,anon,authenticated;
create trigger end_voice96 after update of result on academy.games for each row
 when(old.result is null and new.result is not null) execute function academy.stop_voice96();
create trigger block_voice96 after insert or update of blocked on academy.connections
 for each row execute function academy.stop_voice96();

create function academy.room96(task text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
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
end $$;
revoke all on function academy.room96(text,jsonb) from public,anon,authenticated,service_role;
-- The project already grants authenticated schema usage. Table access remains revoked.
grant execute on function academy.room96(text,jsonb) to authenticated;
create function public.academy_room96(task text,payload jsonb) returns jsonb
 language sql security invoker set search_path='' return academy.room96(task,payload);
revoke all on function public.academy_room96(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.academy_room96(text,jsonb) to authenticated;

create function academy.clean_rooms96() returns void language sql set search_path='' as $$
 delete from academy.lobby_lines96 where sent<=now()-interval '24 hours';
 delete from academy.voice96 where not closed and
   ((other_tab is null and caller_seen<now()-interval '90 seconds') or
    (other_tab is not null and least(caller_seen,other_seen)<now()-interval '35 seconds'));
$$;
revoke all on function academy.clean_rooms96() from public,anon,authenticated,service_role;
select cron.schedule('academy-rooms-expiry','*/10 * * * *','select academy.clean_rooms96()');
