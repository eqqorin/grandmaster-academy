-- Keep the original ID, author, nonce and 24-hour cleanup for every room.
-- For language posts the canonical row is a tombstone before commit: old lobby
-- clients only read non-null bodies. Deleting the row cleans up its room
-- entry, attachments and reactions without a second cleanup task.
create table academy.room_lines113(
  id uuid primary key references academy.lobby_lines96(id) on delete cascade,
  room text not null check(room<>'global'),
  body text not null check(char_length(body) between 1 and 280),
  sent timestamptz not null
);
alter table academy.room_lines113 enable row level security;
revoke all on academy.room_lines113 from public, anon, authenticated;
create index language_feed113 on academy.room_lines113(room,sent desc,id desc);
create index global_feed113 on academy.lobby_lines96(sent desc,id desc) where body is not null;

-- Match the Academy board's six-field FEN syntax before accepting a position.
create function academy.position113(fen text) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
declare
  fields text[]; ranks text[]; rank_text text; n integer; width integer; token text;
begin
  if fen is null or octet_length(fen)>100 then return false; end if;
  fields:=string_to_array(fen,' ');
  if cardinality(fields)<>6 or fields[2] not in ('w','b')
     or (fields[3]<>'-' and (fields[3]='' or fields[3] !~ '^K?Q?k?q?$'))
     or (fields[4]<>'-' and fields[4] !~ (case fields[2] when 'w' then '^[a-h]6$' else '^[a-h]3$' end))
     or fields[5] !~ '^[0-9]{1,6}$' or fields[6] !~ '^[1-9][0-9]{0,5}$' then
    return false;
  end if;
  ranks:=string_to_array(fields[1],'/');
  if cardinality(ranks)<>8 or (ranks[1]||ranks[8]) ~ '[pP]'
     or regexp_count(fields[1],'k')<>1 or regexp_count(fields[1],'K')<>1 then
    return false;
  end if;
  foreach rank_text in array ranks loop
    if rank_text !~ '^[1-8prnbqkPRNBQK]{1,8}$' or rank_text ~ '[1-8][1-8]' then return false; end if;
    width:=0;
    for n in 1..length(rank_text) loop
      token:=substr(rank_text,n,1);
      width:=width+case when token ~ '^[1-8]$' then token::integer else 1 end;
    end loop;
    if width<>8 then return false; end if;
  end loop;
  return true;
end $$;
revoke all on function academy.position113(text) from public,anon,authenticated;

-- Called only inside the authenticated chat RPC. No caller-supplied actor IDs.
create function academy.lobby113(op text,payload jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  uid uuid:=auth.uid();
  actor text:='u:'||uid;
  room_code text:=coalesce(payload->>'room','global');
  message_kind text:=coalesce(payload->>'kind','text');
  attachment text:=payload->>'ref';
  tick timestamptz:=statement_timestamp();
  report_key text:=encode(sha256(convert_to('support-v1:'||actor,'UTF8')),'hex');
  is_admin boolean; founder text; pinned jsonb; items jsonb; response jsonb;
  msg text; tok uuid; target uuid; fresh boolean; row_data record;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if op is null or op not in ('lobby','post','remove','report','pin','unpin')
     or jsonb_typeof(payload) is distinct from 'object'
     or room_code not in ('global','en','ar','bn','de','es','fa','fil','fr','he','hi','id','it',
       'ja','ko','nb','nl','pl','pt-BR','ru','sv','tr','uk','vi','zh-Hans','zh-Hant') then
    return '{"error":"invalid"}';
  end if;
  is_admin:=exists(select from academy.dashboard_admins where user_id=uid);
  select p.id into founder from academy.players p join academy.dashboard_admins a
    on p.id='u:'||a.user_id where lower(p.handle)='eqqo';

  -- The original send and global moderation routines already consume this budget.
  if op<>'post' and not (op in ('remove','report') and room_code='global') then
    if not academy.consume('rooms96:'||actor,100,interval '1 minute') then return '{"error":"slow"}'; end if;
  end if;
  if op in ('pin','post') then
    msg:=btrim(regexp_replace(coalesce(payload->>'body',''),U&'[[:cntrl:]\202A-\202E\2066-\2069]',' ','g'));
  end if;
  if op in ('pin','unpin') then
    if not is_admin then return '{"error":"unavailable"}'; end if;
    if op='pin' and length(msg) not between 1 and 280 then return '{"error":"invalid"}'; end if;
    if not academy.consume('pin112:'||actor,10,interval '1 minute') then return '{"error":"slow"}'; end if;
    if op='pin' then
      insert into academy.pin112(author,body) values(actor,msg)
        on conflict(singleton) do update set author=excluded.author,body=excluded.body,sent=tick;
    else
      delete from academy.pin112 where singleton;
    end if;
  elsif op='post' then
    if coalesce(payload->>'nonce','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return '{"error":"invalid"}'; end if;
    tok:=(payload->>'nonce')::uuid;
    case message_kind
      when 'position' then
        if not academy.position113(attachment) then return '{"error":"invalid"}'; end if;
        msg:='Chess position';
      when 'puzzle' then
        if attachment is null or attachment !~ '^(0|[1-9][0-9]{0,3})$' then return '{"error":"invalid"}'; end if;
        if attachment::int>=1395 then return '{"error":"invalid"}'; end if;
        msg:='Practice puzzle';
      when 'game' then
        if attachment is null or attachment !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return '{"error":"invalid"}'; end if;
        select w.handle||' vs '||b.handle into msg from academy.games g
          join academy.players w on w.id=g.w join academy.players b on b.id=g.b
          where g.id=attachment::uuid and g.kind='queue' and g.result in ('1-0','0-1','1/2-1/2')
          and actor in(g.w,g.b) and cardinality(g.moves)>0 and not academy.blocked_pair(g.w,g.b);
        if msg is null then return '{"error":"unavailable"}'; end if;
      when 'text' then
        if attachment is not null or length(msg) not between 1 and 280 then return '{"error":"invalid"}'; end if;
      else return '{"error":"invalid"}';
    end case;

    -- The very same per-author lock as room96 prevents a retried nonce from
    -- reclassifying or restoring an existing message, even across rooms.
    perform pg_advisory_xact_lock(hashtextextended(actor,9601));
    fresh:=not exists(select from academy.lobby_lines96 where author=actor and nonce=tok);
    response:=academy.room96('send',jsonb_build_object('body',msg,'nonce',tok));
    if response ? 'error' then return response; end if;
    if fresh then
      select l.id,l.body,l.sent into strict row_data from academy.lobby_lines96 l
        where l.author=actor and l.nonce=tok;
      if room_code<>'global' then
        insert into academy.room_lines113(id,room,body,sent)
          values(row_data.id,room_code,row_data.body,row_data.sent);
        update academy.lobby_lines96 set body=null where id=row_data.id;
      end if;
      if message_kind<>'text' then
        insert into academy.lobby_shares112(id,kind,ref) values(row_data.id,message_kind,attachment);
      end if;
    end if;
  elsif op in ('report','remove') then
    if coalesce(payload->>'id','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return '{"error":"invalid"}'; end if;
    target:=(payload->>'id')::uuid;
    select l.author,l.sent,coalesce(r.body,l.body) as body into row_data
      from academy.lobby_lines96 l left join academy.room_lines113 r on r.id=l.id
      where l.id=target and coalesce(r.room,'global')=room_code
        and l.sent>tick-interval '24 hours' and coalesce(r.body,l.body) is not null
        and (is_admin or not academy.blocked_pair(actor,l.author)) for update of l;
    if not found or (op='remove' and not is_admin and row_data.author<>actor)
      or (op='report' and row_data.author=actor) then return '{"error":"unavailable"}'; end if;
    if room_code='global' then
      response:=academy.room96(op,jsonb_build_object('id',target));
      if response ? 'error' then return response; end if;
    elsif op='remove' then
      delete from academy.room_lines113 where id=target;
      delete from academy.lobby_shares112 where id=target;
    else
      if not academy.consume('report96:'||actor,10,interval '1 hour') then return '{"error":"slow"}'; end if;
      insert into academy.tickets(owner_key,nonce,topic,body)
        select report_key,target,'chat','Lobby ('||room_code||') · '||p.handle||' · '||row_data.sent::text
          ||E'\n'||row_data.body||coalesce(' · '||s.ref,'')
          from academy.players p left join academy.lobby_shares112 s on s.id=target
          where p.id=row_data.author on conflict(owner_key,nonce) do nothing;
    end if;
  end if;

  select jsonb_build_object('body',a.body,'handle',p.handle,'sent',a.sent,'founder',coalesce(p.id=founder,false))
    into pinned from academy.pin112 a join academy.players p on p.id=a.author
    where not academy.blocked_pair(actor,a.author)
      and not exists(select from academy.mutes113 m where m.owner_id=actor and m.peer=a.author);

  -- Apply privacy and moderation filters before limiting to 40 lines.
  with feed as (
    select l.id,l.author,l.body,l.sent from academy.lobby_lines96 l
      where room_code='global' and l.sent>tick-interval '24 hours' and l.body is not null
    union all
    select r.id,l.author,r.body,r.sent from academy.room_lines113 r
      join academy.lobby_lines96 l on l.id=r.id
      where r.room=room_code and r.sent>tick-interval '24 hours'
  ), visible as (
    select f.id,p.handle,f.author=actor as mine,f.body,f.sent,coalesce(s.kind,'text') as kind,s.ref,
      coalesce(f.author=founder,false) as founder,
      exists(select from academy.connections a join academy.connections b on a.src=b.dst and a.dst=b.src
        where a.src=actor and a.dst=f.author and not a.blocked and not b.blocked) as friend
    from feed f join academy.players p on p.id=f.author left join academy.lobby_shares112 s on s.id=f.id
      where p.handle is not null and not academy.blocked_pair(actor,f.author)
        and not exists(select from academy.mutes113 m where m.owner_id=actor and m.peer=f.author)
        and not exists(select from academy.tickets t where t.owner_key=report_key and t.nonce=f.id and t.topic='chat')
      order by f.sent desc,f.id desc limit 40
  )
  select coalesce(jsonb_agg(to_jsonb(v) order by v.sent,v.id),'[]') into items from visible v;
  return jsonb_build_object('room',room_code,'slot',floor(extract(epoch from tick)/900)::bigint,
    'admin',is_admin,'items',items,'pin',pinned);
end $$;
revoke all on function academy.lobby113(text,jsonb) from public,anon,authenticated;

