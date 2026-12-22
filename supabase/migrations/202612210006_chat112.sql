-- Chat storage stays private. No browser-supplied actor IDs, player roles or game moves.
create table academy.dm112 (
 id uuid primary key default gen_random_uuid(),
 sender text not null, recipient text not null, nonce uuid not null,
 body text not null check(length(body) between 1 and 500),
 kind text not null check(kind in ('text','puzzle','game')), ref text,
 sent timestamptz not null default clock_timestamp(), read_at timestamptz,
 reported boolean not null default false, unique(sender,nonce),
 check(sender<>recipient),
 foreign key(sender,recipient) references academy.connections(src,dst) on delete cascade,
 foreign key(recipient,sender) references academy.connections(src,dst) on delete cascade
);
create index dm112_sent on academy.dm112(sender,recipient,sent desc,id desc);
create index dm112_received on academy.dm112(recipient,sender,sent desc,id desc);
create index dm112_unread on academy.dm112(recipient,sender) where read_at is null and not reported;
create table academy.lobby_shares112 (
 id uuid primary key references academy.lobby_lines96(id) on delete cascade,
 kind text not null check(kind in ('game','puzzle')), ref text not null
);
create table academy.pin112 (
 singleton boolean primary key default true check(singleton),
 author text not null references academy.players(id) on delete cascade,
 body text not null check(length(body) between 1 and 280),
 sent timestamptz not null default now()
);
alter table academy.dm112 enable row level security;
alter table academy.lobby_shares112 enable row level security;
alter table academy.pin112 enable row level security;
revoke all on academy.dm112,academy.lobby_shares112,academy.pin112 from public,anon,authenticated;

create function academy.chat112(op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); actor text:='u:'||uid::text;
 other text; who text; founder_id text; admin boolean;
 msg text; mode112 text:=coalesce(payload->>'kind','text');
 ref112 text:=payload->>'ref'; tok uuid; item_id uuid;
 answer jsonb; rows112 jsonb; pin_data jsonb; unread_count bigint;
 source_line academy.dm112; query112 text:=lower(btrim(coalesce(payload->>'search','')));
begin
 if uid is null or public.academy_membership()->>'handle' is null or
    not exists(select from auth.users u where u.id=uid and u.email_confirmed_at is not null
     and not coalesce(u.is_anonymous,false) and u.deleted_at is null
     and (u.banned_until is null or u.banned_until<=now())) then
    raise exception 'Sign in required';
 end if;
 if op is null or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>5000
   then return '{"error":"invalid"}'; end if;
 if not academy.consume('chat112:'||actor,110,interval '1 minute') then return '{"error":"slow"}'; end if;

  if op='challenge' then
    declare
      recipient112 text:=payload->>'handle';
      selection112 text:=(payload->>'seconds')||'+'||(payload->>'inc');
      base112 integer;
      bonus112 integer;
      reply112 jsonb;
    begin
      if recipient112 is null or recipient112 !~ '^[a-zA-Z][a-zA-Z0-9_]{2,19}$'
        or selection112 is null or selection112 not in ('60+0','180+0','180+2','300+0','600+0','900+10') then
        return '{"error":"invalid"}'::jsonb;
      end if;
      base112:=(payload->>'seconds')::integer;
      bonus112:=(payload->>'inc')::integer;
      -- Serialize the sender availability check with matchmaking as well.
      perform pg_advisory_xact_lock(918251);
      if exists (select from academy.games as g112 where g112.result is null and g112.seconds<86400
        and actor in (g112.w,g112.b,g112.reserved) and (g112.b is not null or g112.stamp>clock_timestamp()-
        case when g112.kind='queue' then interval '2 minutes' else interval '30 minutes' end)) then
        return '{"error":"active"}'::jsonb;
      end if;
      -- Reuse the existing atomic invite and its visibility, opt-in, blocking,
      -- live game, rate limit and seating checks. Never create a public link.
      reply112:=public.academy_match85('challenge',null,recipient112);
      if reply112->>'id' is null then return reply112; end if;
      -- Both seats and the final clock are committed in the same transaction.
      update academy.games as g112
         set seconds=base112,inc=bonus112,white_ms=base112*1000,black_ms=base112*1000
       where g112.id=(reply112->>'id')::uuid and g112.w=actor and g112.kind='friend'
         and not g112.rated and g112.reserved is not null and g112.b is null
         and g112.result is null and cardinality(g112.moves)=0;
      if not found then raise exception 'Challenge unavailable'; end if;
      return reply112;
    end;
  end if;

 select p.id into founder_id from academy.players p join academy.dashboard_admins a
   on p.id='u:'||a.user_id::text where lower(p.handle)='eqqo';
 admin:=exists(select from academy.dashboard_admins where user_id=uid);

 if op in ('games','game') then
   if op='game' then
     if ref112 is null or ref112 !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return '{"error":"invalid"}'; end if;
     item_id:=ref112::uuid;
   end if;
   select coalesce(jsonb_agg(to_jsonb(x) order by x.stamp desc,x.id desc),'[]') into rows112
   from (select g.id,w.handle as white,b.handle as black,g.moves,g.stamp,g.result
     from academy.games g join academy.players w on w.id=g.w join academy.players b on b.id=g.b
     where g.kind='queue' and g.result in ('1-0','0-1','1/2-1/2') and cardinality(g.moves)>0
       and ((op='games' and actor in (g.w,g.b)) or (op='game' and g.id=item_id))
       and not academy.blocked_pair(actor,g.w) and not academy.blocked_pair(actor,g.b)
       and w.handle is not null and b.handle is not null
     order by g.stamp desc,g.id desc limit 25) x;
   if op='games' then return jsonb_build_object('items',rows112); end if;
   return coalesce(rows112->0,'{"error":"unavailable"}'::jsonb);
 end if;

 if op in ('report_dm','remove','report') and coalesce(payload->>'id','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}
   msg:=btrim(regexp_replace(coalesce(payload->>'body',''),U&'[[:cntrl:]\202A-\202E\2066-\2069]',' ','g'));
   if op='pin' then
     if not admin then return '{"error":"unavailable"}'; end if;
     if length(msg) not between 1 and 280 then return '{"error":"invalid"}'; end if;
   else
     if coalesce(payload->>'nonce','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return '{"error":"invalid"}'; end if;
     tok:=(payload->>'nonce')::uuid;
     if mode112='puzzle' then
       if ref112 is null or ref112 !~ '^(0|[1-9][0-9]{0,3})$' then return '{"error":"invalid"}'; end if;
       if ref112::int>=1395 then return '{"error":"invalid"}'; end if;
       msg:='Practice puzzle';
     elsif mode112='game' then
       if ref112 is null or ref112 !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return '{"error":"invalid"}'; end if;
       select w.handle||' vs '||b.handle into msg from academy.games g
         join academy.players w on w.id=g.w join academy.players b on b.id=g.b
         where g.id=ref112::uuid and g.kind='queue' and g.result in ('1-0','0-1','1/2-1/2')
         and actor in(g.w,g.b) and cardinality(g.moves)>0 and not academy.blocked_pair(g.w,g.b);
       if msg is null then return '{"error":"unavailable"}'; end if;
     elsif mode112<>'text' or ref112 is not null or length(msg) not between 1 and (case when op='dm' then 500 else 280 end)
       then return '{"error":"invalid"}'; end if;
   end if;
 end if;

 if op in ('post','lobby','remove','report','pin','unpin') then
   if op in ('pin','unpin') then
     if not admin then return '{"error":"unavailable"}'; end if;
     if not academy.consume('pin112:'||actor,10,interval '1 minute') then return '{"error":"slow"}'; end if;
     if op='pin' then
       insert into academy.pin112(author,body) values(actor,msg)
         on conflict(singleton) do update set author=excluded.author,body=excluded.body,sent=now();
     else delete from academy.pin112 where singleton; end if;
   end if;
   if op='post' then
     answer:=academy.room96('send',jsonb_build_object('body',msg,'nonce',tok));
     if answer ? 'error' then return answer; end if;
     if mode112 in ('puzzle','game') then
       insert into academy.lobby_shares112(id,kind,ref)
         select l.id,mode112,ref112 from academy.lobby_lines96 l
           where l.author=actor and l.nonce=tok and l.body=msg and l.sent=statement_timestamp()
         on conflict do nothing;
     end if;
   elsif op in ('remove','report') then
     answer:=academy.room96(op,jsonb_build_object('id',payload->>'id'));
   else answer:=academy.room96('lobby','{}'); end if;
   if answer ? 'error' then return answer; end if;
   select jsonb_build_object('body',a.body,'handle',p.handle,'sent',a.sent,'founder',coalesce(p.id=founder_id,false))
     into pin_data from academy.pin112 a join academy.players p on p.id=a.author
     where not academy.blocked_pair(actor,a.author);
   select coalesce(jsonb_agg(i.item||jsonb_build_object('kind',coalesce(s.kind,'text'),'ref',s.ref,
     'founder',coalesce(p.id=founder_id,false),
     'friend',exists(select from academy.connections a join academy.connections b
       on a.src=b.dst and a.dst=b.src where a.src=actor and a.dst=p.id and not a.blocked and not b.blocked))
     order by i.ord),'[]') into rows112
     from jsonb_array_elements(answer->'items') with ordinality i(item,ord)
     join academy.players p on lower(p.handle)=lower(i.item->>'handle')
     left join academy.lobby_shares112 s on s.id=(i.item->>'id')::uuid;
   return answer||jsonb_build_object('items',rows112,'pin',pin_data);
 end if;

 if op in ('thread','dm','report_dm') then
   select p.id,p.handle into other,who from academy.players p join auth.users u on 'u:'||u.id::text=p.id
     where lower(p.handle)=lower(payload->>'handle') and p.id<>actor and u.email_confirmed_at is not null
       and not coalesce(u.is_anonymous,false) and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
   if other is null then return '{"error":"unavailable"}'; end if;
   perform pg_advisory_xact_lock(hashtextextended(least(actor,other)||greatest(actor,other),661));
   if (select count(*) from academy.connections c where not c.blocked and
       ((c.src=actor and c.dst=other) or (c.src=other and c.dst=actor)))<>2 then return '{"error":"unavailable"}'; end if;
   if op='dm' then
     if not exists(select from academy.dm112 d where d.sender=actor and d.nonce=tok) then
       if not academy.consume('dm112:'||actor,30,interval '1 minute') then return '{"error":"slow"}'; end if;
       insert into academy.dm112(sender,recipient,nonce,body,kind,ref)
         values(actor,other,tok,msg,mode112,ref112) on conflict(sender,nonce) do nothing;
     end if;
   elsif op='report_dm' then
     select * into source_line from academy.dm112 d
       where d.id=(payload->>'id')::uuid and d.recipient=actor and d.sender=other and not d.reported;
     if not found then return '{"error":"unavailable"}'; end if;
     if not academy.consume('report112:'||actor,10,interval '1 hour') then return '{"error":"slow"}'; end if;
     insert into academy.tickets(owner_key,nonce,topic,body)
       values(encode(sha256(convert_to('support-v1:'||actor,'UTF8')),'hex'),source_line.id,'chat',
         'Direct message · '||who||' · '||source_line.sent::text||E'\n'||source_line.body||coalesce(' · '||source_line.ref,''))
       on conflict(owner_key,nonce) do nothing;
     update academy.dm112 set reported=true where id=source_line.id;
   end if;
   update academy.dm112 set read_at=now() where sender=other and recipient=actor and read_at is null;
   update academy.welcome_messages111 set read_at=now() where recipient=actor and sender=other and read_at is null;
   with recent as (
     select d.id::text,d.body,d.kind,d.ref,d.sent,d.sender=actor as mine from academy.dm112 d
       where ((d.sender=actor and d.recipient=other) or (d.sender=other and d.recipient=actor))
         and (not d.reported or d.sender=actor)
       order by d.sent desc,d.id desc limit 60
   ), lines as (
     select * from recent union all
     select 'welcome',m.body,'welcome',null,m.sent_at,m.sender=actor from academy.welcome_messages111 m
       where (m.sender=actor and m.recipient=other) or (m.recipient=actor and m.sender=other)
   ) select coalesce(jsonb_agg(to_jsonb(l) order by l.sent,l.id),'[]') into rows112 from lines l;
   answer:=jsonb_build_object('handle',who,'founder',coalesce(other=founder_id,false),'items',rows112);
 elsif op='inbox' then
   with friends as (
     select p.handle,p.id from academy.connections a join academy.connections b on b.src=a.dst and b.dst=a.src
       join academy.players p on p.id=a.dst
       where a.src=actor and not a.blocked and not b.blocked and p.handle is not null
         and (query112='' or strpos(lower(p.handle),query112)>0)
   ), previews as (
     select f.handle,coalesce(f.id=founder_id,false) as founder,
       (select count(*) from academy.dm112 d where d.sender=f.id and d.recipient=actor and d.read_at is null and not d.reported) as unread,
       coalesce(latest.body,m.body) as preview,coalesce(latest.sent,m.sent_at) as sent
       from friends f left join lateral (
         select d.body,d.sent from academy.dm112 d where
           ((d.sender=actor and d.recipient=f.id) or (d.sender=f.id and d.recipient=actor))
           and (not d.reported or d.sender=actor)
           order by d.sent desc,d.id desc limit 1
       ) latest on true left join academy.welcome_messages111 m on m.recipient=actor and m.sender=f.id
       order by sent desc nulls last,f.handle limit 80
   ) select jsonb_build_object('items',coalesce(jsonb_agg(to_jsonb(v) order by v.sent desc nulls last,v.handle),'[]'))
       into answer from previews v;
 elsif op='unread' then answer:='{}';
 else return '{"error":"invalid"}'; end if;
 select count(*) into unread_count from academy.dm112 d
   where d.recipient=actor and d.read_at is null and not d.reported and not academy.blocked_pair(actor,d.sender);
 return answer||jsonb_build_object('unread',unread_count);
end $$;
revoke all on function academy.chat112(text,jsonb) from public,anon;
grant execute on function academy.chat112(text,jsonb) to authenticated;
create function public.academy_chat112(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select academy.chat112(op,payload)$$;
revoke all on function public.academy_chat112(text,jsonb) from public,anon;
grant execute on function public.academy_chat112(text,jsonb) to authenticated;

    then return '{"error":"invalid"}'; end if;
 if op in ('post','dm','pin') then
   msg:=btrim(regexp_replace(coalesce(payload->>'body',''),U&'[[:cntrl:]\202A-\202E\2066-\2069]',' ','g'));
   if op='pin' then
     if not admin then return '{"error":"unavailable"}'; end if;
     if length(msg) not between 1 and 280 then return '{"error":"invalid"}'; end if;
   else
     if coalesce(payload->>'nonce','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return '{"error":"invalid"}'; end if;
     tok:=(payload->>'nonce')::uuid;
     if mode112='puzzle' then
       if ref112 is null or ref112 !~ '^(0|[1-9][0-9]{0,3})$' then return '{"error":"invalid"}'; end if;
       if ref112::int>=1395 then return '{"error":"invalid"}'; end if;
       msg:='Practice puzzle';
     elsif mode112='game' then
       if ref112 is null or ref112 !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return '{"error":"invalid"}'; end if;
       select w.handle||' vs '||b.handle into msg from academy.games g
         join academy.players w on w.id=g.w join academy.players b on b.id=g.b
         where g.id=ref112::uuid and g.kind='queue' and g.result in ('1-0','0-1','1/2-1/2')
         and actor in(g.w,g.b) and cardinality(g.moves)>0 and not academy.blocked_pair(g.w,g.b);
       if msg is null then return '{"error":"unavailable"}'; end if;
     elsif mode112<>'text' or ref112 is not null or length(msg) not between 1 and (case when op='dm' then 500 else 280 end)
       then return '{"error":"invalid"}'; end if;
   end if;
 end if;

 if op in ('post','lobby','remove','report','pin','unpin') then
   if op in ('pin','unpin') then
     if not admin then return '{"error":"unavailable"}'; end if;
     if not academy.consume('pin112:'||actor,10,interval '1 minute') then return '{"error":"slow"}'; end if;
     if op='pin' then
       insert into academy.pin112(author,body) values(actor,msg)
         on conflict(singleton) do update set author=excluded.author,body=excluded.body,sent=now();
     else delete from academy.pin112 where singleton; end if;
   end if;
   if op='post' then
     answer:=academy.room96('send',jsonb_build_object('body',msg,'nonce',tok));
     if answer ? 'error' then return answer; end if;
     if mode112 in ('puzzle','game') then
       insert into academy.lobby_shares112(id,kind,ref)
         select l.id,mode112,ref112 from academy.lobby_lines96 l
           where l.author=actor and l.nonce=tok and l.body=msg and l.sent=statement_timestamp()
         on conflict do nothing;
     end if;
   elsif op in ('remove','report') then
     answer:=academy.room96(op,jsonb_build_object('id',payload->>'id'));
   else answer:=academy.room96('lobby','{}'); end if;
   if answer ? 'error' then return answer; end if;
   select jsonb_build_object('body',a.body,'handle',p.handle,'sent',a.sent,'founder',coalesce(p.id=founder_id,false))
     into pin_data from academy.pin112 a join academy.players p on p.id=a.author
     where not academy.blocked_pair(actor,a.author);
   select coalesce(jsonb_agg(i.item||jsonb_build_object('kind',coalesce(s.kind,'text'),'ref',s.ref,
     'founder',coalesce(p.id=founder_id,false),
     'friend',exists(select from academy.connections a join academy.connections b
       on a.src=b.dst and a.dst=b.src where a.src=actor and a.dst=p.id and not a.blocked and not b.blocked))
     order by i.ord),'[]') into rows112
     from jsonb_array_elements(answer->'items') with ordinality i(item,ord)
     join academy.players p on lower(p.handle)=lower(i.item->>'handle')
     left join academy.lobby_shares112 s on s.id=(i.item->>'id')::uuid;
   return answer||jsonb_build_object('items',rows112,'pin',pin_data);
 end if;

 if op in ('thread','dm','report_dm') then
   select p.id,p.handle into other,who from academy.players p join auth.users u on 'u:'||u.id::text=p.id
     where lower(p.handle)=lower(payload->>'handle') and p.id<>actor and u.email_confirmed_at is not null
       and not coalesce(u.is_anonymous,false) and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
   if other is null then return '{"error":"unavailable"}'; end if;
   perform pg_advisory_xact_lock(hashtextextended(least(actor,other)||greatest(actor,other),661));
   if (select count(*) from academy.connections c where not c.blocked and
       ((c.src=actor and c.dst=other) or (c.src=other and c.dst=actor)))<>2 then return '{"error":"unavailable"}'; end if;
   if op='dm' then
     if not exists(select from academy.dm112 d where d.sender=actor and d.nonce=tok) then
       if not academy.consume('dm112:'||actor,30,interval '1 minute') then return '{"error":"slow"}'; end if;
       insert into academy.dm112(sender,recipient,nonce,body,kind,ref)
         values(actor,other,tok,msg,mode112,ref112) on conflict(sender,nonce) do nothing;
     end if;
   elsif op='report_dm' then
     select * into source_line from academy.dm112 d
       where d.id=(payload->>'id')::uuid and d.recipient=actor and d.sender=other and not d.reported;
     if not found then return '{"error":"unavailable"}'; end if;
     if not academy.consume('report112:'||actor,10,interval '1 hour') then return '{"error":"slow"}'; end if;
     insert into academy.tickets(owner_key,nonce,topic,body)
       values(encode(sha256(convert_to('support-v1:'||actor,'UTF8')),'hex'),source_line.id,'chat',
         'Direct message · '||who||' · '||source_line.sent::text||E'\n'||source_line.body||coalesce(' · '||source_line.ref,''))
       on conflict(owner_key,nonce) do nothing;
     update academy.dm112 set reported=true where id=source_line.id;
   end if;
   update academy.dm112 set read_at=now() where sender=other and recipient=actor and read_at is null;
   update academy.welcome_messages111 set read_at=now() where recipient=actor and sender=other and read_at is null;
   with recent as (
     select d.id::text,d.body,d.kind,d.ref,d.sent,d.sender=actor as mine from academy.dm112 d
       where ((d.sender=actor and d.recipient=other) or (d.sender=other and d.recipient=actor))
         and (not d.reported or d.sender=actor)
       order by d.sent desc,d.id desc limit 60
   ), lines as (
     select * from recent union all
     select 'welcome',m.body,'welcome',null,m.sent_at,m.sender=actor from academy.welcome_messages111 m
       where (m.sender=actor and m.recipient=other) or (m.recipient=actor and m.sender=other)
   ) select coalesce(jsonb_agg(to_jsonb(l) order by l.sent,l.id),'[]') into rows112 from lines l;
   answer:=jsonb_build_object('handle',who,'founder',coalesce(other=founder_id,false),'items',rows112);
 elsif op='inbox' then
   with friends as (
     select p.handle,p.id from academy.connections a join academy.connections b on b.src=a.dst and b.dst=a.src
       join academy.players p on p.id=a.dst
       where a.src=actor and not a.blocked and not b.blocked and p.handle is not null
         and (query112='' or strpos(lower(p.handle),query112)>0)
   ), previews as (
     select f.handle,coalesce(f.id=founder_id,false) as founder,
       (select count(*) from academy.dm112 d where d.sender=f.id and d.recipient=actor and d.read_at is null and not d.reported) as unread,
       coalesce(latest.body,m.body) as preview,coalesce(latest.sent,m.sent_at) as sent
       from friends f left join lateral (
         select d.body,d.sent from academy.dm112 d where
           ((d.sender=actor and d.recipient=f.id) or (d.sender=f.id and d.recipient=actor))
           and (not d.reported or d.sender=actor)
           order by d.sent desc,d.id desc limit 1
       ) latest on true left join academy.welcome_messages111 m on m.recipient=actor and m.sender=f.id
       order by sent desc nulls last,f.handle limit 80
   ) select jsonb_build_object('items',coalesce(jsonb_agg(to_jsonb(v) order by v.sent desc nulls last,v.handle),'[]'))
       into answer from previews v;
 elsif op='unread' then answer:='{}';
 else return '{"error":"invalid"}'; end if;
 select count(*) into unread_count from academy.dm112 d
   where d.recipient=actor and d.read_at is null and not d.reported and not academy.blocked_pair(actor,d.sender);
 return answer||jsonb_build_object('unread',unread_count);
end $$;
revoke all on function academy.chat112(text,jsonb) from public,anon;
grant execute on function academy.chat112(text,jsonb) to authenticated;
create function public.academy_chat112(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select academy.chat112(op,payload)$$;
revoke all on function public.academy_chat112(text,jsonb) from public,anon;
grant execute on function public.academy_chat112(text,jsonb) to authenticated;
