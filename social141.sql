-- Board locations expire. The realtime channel only signals invalidation.
-- All document and board reads repeat the verified study permissions check.
create table academy.study141_board (
  study uuid primary key references academy.study140(id) on delete cascade,
  revision bigint not null,
  chapter int not null,
  history jsonb not null,
  expires timestamptz not null
);
create table academy.study141_review (
  study uuid not null references academy.study140(id) on delete cascade,
  player text not null references academy.players(id) on delete cascade,
  ticket uuid not null unique default gen_random_uuid(),
  stars smallint not null check(stars between 1 and 5),
  body text not null check(char_length(body)<=500),
  status text not null check(status in ('pending','approved','declined')),
  updated timestamptz not null default now(),
  primary key(study,player)
);
create index study141_queue on academy.study141_review(status,updated);
alter table academy.study141_board enable row level security;
alter table academy.study141_review enable row level security;
revoke all on academy.study141_board,academy.study141_review from public,anon,authenticated;

create function academy.study141_notify(sid uuid) returns void
language plpgsql security invoker set search_path='' as $$
begin
  perform realtime.send('{}'::jsonb,'refresh','study141-'||sid::text,false);
exception when others then
  -- A temporary Realtime interruption must not prevent a study save.
  return;
end $$;
revoke all on function academy.study141_notify(uuid) from public,anon,authenticated;

create function academy.study141_changed() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if old.status='published' or new.status='published' or
     exists(select from academy.study140_member where study=old.id) then
    perform academy.study141_notify(old.id);
  end if;
  return null;
end $$;
revoke all on function academy.study141_changed() from public,anon,authenticated;
create trigger study141_changed after update or delete on academy.study140
  for each row execute function academy.study141_changed();

create function academy.study141_api(action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor text:='u:'||auth.uid()::text;
  sid uuid:=(args->>'id')::uuid;
  book academy.study140;
  info jsonb;
  result jsonb;
  idx int;
  path jsonb;
  current_node jsonb;
  move text;
  msg text;
  score int;
  rating_id uuid;
begin
  if action='sync' then
    info:=academy.study140_api('get',args);
    if info ? 'error' then return info; end if;
    select jsonb_build_object('index',b.chapter,'history',b.history) into result
      from academy.study141_board b join academy.study140 s on s.id=b.study and s.revision=b.revision
      where b.study=sid and b.expires>now() and not academy.blocked_pair(actor,s.author)
        and b.revision=coalesce(info->>'revision',args->>'revision')::bigint;
    return jsonb_build_object('record',info,'cursor',result);
  end if;

  info:=academy.study140_api('info','{}'::jsonb);
  if info ? 'error' then return info; end if;
  if (info->>'active')::boolean then return '{"error":"active"}'; end if;

  if action='trends' then
    -- Each player has one vote. Rank by points above neutral this week.
    select coalesce(jsonb_agg(to_jsonb(x) order by x.points desc,x.recent desc,x.average desc,x.id),'[]'::jsonb)
      into result from (
        select s.id,s.title,p.handle as owner,round(avg(r.stars),1) as average,count(*) as total,
          count(*) filter(where r.updated>now()-interval '7 days') as recent,
          sum(r.stars-3) filter(where r.updated>now()-interval '7 days') as points
        from academy.study140 s join academy.players p on p.id=s.author
        join academy.study141_review r on r.study=s.id and r.status='approved'
        where s.status='published' and not academy.blocked_pair(actor,s.author)
          and not academy.blocked_pair(actor,r.player) and not academy.blocked_pair(s.author,r.player)
          and not exists(select from academy.study140_member m where m.study=s.id and m.player=r.player and m.permission='editor')
        group by s.id,p.handle
        having sum(r.stars-3) filter(where r.updated>now()-interval '7 days')>0
        order by points desc,recent desc,average desc,s.id limit 6
      ) x;
    return result;
  end if;

  if action in ('queue','approve','decline') then
    if info->>'admin' is distinct from 'true' then return '{"error":"access"}'; end if;
    if action='queue' then
      select coalesce(jsonb_agg(to_jsonb(q) order by q.updated,q.ticket),'[]'::jsonb) into result from (
        select r.ticket,r.stars,r.body,r.updated,p.handle,s.title
        from academy.study141_review r join academy.players p on p.id=r.player
          join academy.study140 s on s.id=r.study
        where r.status='pending' and s.status='published' and r.player<>actor
        order by r.updated,r.ticket limit 30
      ) q;
      return result;
    end if;
    update academy.study141_review r set status=case when action='approve' then 'approved' else 'declined' end, updated=now()
      from academy.study140 s where s.id=r.study and s.status='published' and r.player<>actor
        and r.ticket=(args->>'ticket')::uuid and (r.status='pending' or (action='decline' and r.status='approved'));
    if not found then return '{"error":"access"}'; end if;
    return '{"ok":true}';
  end if;

  if action='withdraw' then
    delete from academy.study141_review where player=actor and study=sid;
    return '{"ok":true}';
  end if;
  if action in ('lead','end','rate') then
    select * into book from academy.study140 where id=sid for update;
  elsif action='reviews' then
    select * into book from academy.study140 where id=sid;
  else return '{"error":"invalid"}';
  end if;
  if book.id is null or academy.blocked_pair(actor,book.author) then return '{"error":"access"}'; end if;
  if action in ('lead','end') then
    if actor<>book.author then return '{"error":"access"}'; end if;
    if not academy.consume('study141board:'||actor,180,interval '1 minute') then return '{"error":"limit"}'; end if;
    if action='end' then
      delete from academy.study141_board where study=sid;
    else
      if book.status<>'published' and not exists(select from academy.study140_member where study=sid)
        then return '{"error":"access"}'; end if;
      if book.revision is distinct from (args->>'revision')::bigint then return '{"error":"conflict"}'; end if;
      idx:=(args->>'index')::int;
      path:=args->'history';
      if idx is null or idx<0 or idx>=jsonb_array_length(book.doc->'chapters') or jsonb_typeof(path) is distinct from 'array'
        then return '{"error":"invalid"}'; end if;
      if jsonb_array_length(path)>600 or octet_length(path::text)>12000 then return '{"error":"invalid"}'; end if;
      current_node:=book.doc->'chapters'->idx->'root';
      for move in select jsonb_array_elements_text(path) loop
        if move is null or move!~'^[a-h1-8KQRBNx=O+#-]{1,15}$' then return '{"error":"invalid"}'; end if;
        select k into current_node from jsonb_array_elements(current_node->'kids') k where k->>'san'=move limit 1;
        if not found then return '{"error":"invalid"}'; end if;
      end loop;
      insert into academy.study141_board(study,revision,chapter,history,expires)
        values(sid,book.revision,idx,path,now()+interval '90 seconds')
        on conflict(study) do update set revision=excluded.revision,chapter=excluded.chapter,history=excluded.history,expires=excluded.expires;
    end if;
    perform academy.study141_notify(sid);
    return '{"ok":true}';
  end if;

  if book.status<>'published' then return '{"error":"access"}'; end if;
  if action='rate' then
    if actor=book.author or exists(select from academy.study140_member where study=sid and player=actor and permission='editor')
      then return '{"error":"access"}'; end if;
    if book.revision is distinct from (args->>'revision')::bigint then return '{"error":"conflict"}'; end if;
    score:=(args->>'stars')::int;
    msg:=btrim(coalesce(args->>'body',''));
    if score is null or score not between 1 and 5 or char_length(msg)>500 then return '{"error":"invalid"}'; end if;
    if not academy.consume('study141rate:'||actor,12,interval '1 minute') then return '{"error":"limit"}'; end if;
    if msg<>'' and academy.chat_violation135(msg) is not null then return '{"error":"moderation"}'; end if;
    insert into academy.study141_review(study,player,stars,body,status)
      values(sid,actor,score,msg,case when msg='' then 'approved' else 'pending' end)
      on conflict(study,player) do update set stars=excluded.stars,body=excluded.body,status=excluded.status,
        updated=now(),ticket=excluded.ticket;
    return '{"ok":true}';
  end if;
  with visible as (
    select r.*,p.handle from academy.study141_review r join academy.players p on p.id=r.player
    where r.study=sid and r.status='approved' and not academy.blocked_pair(actor,r.player)
      and not academy.blocked_pair(book.author,r.player)
      and not exists(select from academy.study140_member m where m.study=sid and m.player=r.player and m.permission='editor')
  )
  select jsonb_build_object(
    'average',(select round(avg(stars),1) from visible),'total',(select count(*) from visible),
    'mine',(select jsonb_build_object('stars',stars,'body',body,'status',status) from academy.study141_review where study=sid and player=actor),
    'items',coalesce((select jsonb_agg(to_jsonb(t) order by t.updated desc) from (
      select handle,stars,body,updated,case when info->>'admin'='true' and player<>actor then ticket end as ticket
      from visible where body<>'' order by updated desc limit 30) t),'[]'::jsonb)
  ) into result;
  return result;
exception when invalid_text_representation or numeric_value_out_of_range or invalid_parameter_value then return '{"error":"invalid"}';
end $$;
revoke all on function academy.study141_api(text,jsonb) from public,anon,authenticated;
grant execute on function academy.study141_api(text,jsonb) to authenticated;
create function public.academy_study141(action text,args jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select academy.study141_api(action,args)
$$;
revoke all on function public.academy_study141(text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_study141(text,jsonb) to authenticated;
notify pgrst,'reload schema';
