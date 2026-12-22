-- Private Academy notebooks and a single authenticated, revision-checked API.
-- Keep the backing tables out of PostgREST. No direct client grants.
create table academy.study140 (
  id uuid primary key default gen_random_uuid(),
  author text not null references academy.players(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  folder text not null default '' check (char_length(folder) <= 80),
  doc jsonb not null,
  revision bigint not null default 1,
  updated timestamptz not null default now(),
  status text not null default 'private' check (status in ('private','pending','published','declined'))
);
create index study140_author on academy.study140(author,updated desc,id);
create index study140_status on academy.study140(status,updated desc,id);
create table academy.study140_member (
  study uuid not null references academy.study140(id) on delete cascade,
  player text not null references academy.players(id) on delete cascade,
  permission text not null check (permission in ('viewer','editor')),
  primary key (study,player)
);
create index study140_member_player on academy.study140_member(player,study);
alter table academy.study140 enable row level security;
alter table academy.study140_member enable row level security;
revoke all on academy.study140, academy.study140_member from public, anon, authenticated;

-- Validate the text visible to others with the same moderation checks as chat.
-- Keep titles and notes for private notebooks private until explicitly shared.
create function academy.study140_screen(book jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare field text;
begin
  for field in
    select book->>'title' union all select book->>'folder'
    union all select c->>'title' from jsonb_array_elements(book->'chapters') c
    union all select x #>> '{}' from jsonb_path_query(book,'strict $.chapters[*].root.**.note', '{}', true) x
    union all select x #>> '{}' from jsonb_path_query(book,'strict $.chapters[*].root.**.question','{}',true) x
  loop
    if nullif(btrim(field),'') is not null and academy.chat_violation135(field) is not null then return false; end if;
  end loop;
  return true;
end $$;
revoke all on function academy.study140_screen(jsonb) from public, anon, authenticated;

-- The definer function lives in the unexposed schema to consult protected
-- membership, game, moderation and block records. It accepts no caller identity.
create function academy.study140_api(action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  actor text := 'u:' || who::text;
  admin boolean;
  active boolean;
  sid uuid := (args->>'id')::uuid;
  expected bigint := (args->>'revision')::bigint;
  target text;
  scope text := args->>'scope';
  desired text := args->>'role';
  book jsonb := args->'doc';
  t text := btrim(book->>'title');
  f text := coalesce(btrim(book->>'folder'),'');
  study_row academy.study140;
  permission text;
  output jsonb;
begin
  if who is null or not exists(
      select from auth.users u join academy.players p on p.id='u:'||u.id::text
      where u.id=who and u.email_confirmed_at is not null and p.handle is not null
        and not coalesce(u.is_anonymous,false) and u.deleted_at is null
        and (u.banned_until is null or u.banned_until <= now())) then
    return '{"error":"auth"}';
  end if;
  admin := exists(select from academy.dashboard_admins where user_id=who);
  -- Mirror the live clocks without updating game records or awaiting a timeout worker.
  active := exists(select from academy.games where result is null and b is not null and actor in (w,b)
    and stamp+(case when cardinality(moves)%2=0 then white_ms else black_ms end)*interval '1 millisecond'>now())
    or exists(select from academy.custom119 g where g.status='active' and actor in (g.host,g.guest)
      and (g.seconds=0 or g.stamp+(case when academy_custom119.turn_of(g)='w' then g.white_ms else g.black_ms end)
        *interval '1 millisecond'>now()));
  if action='info' then return jsonb_build_object('admin',admin,'active',active); end if;
  if active then return '{"error":"active"}'; end if;

  if action='list' then
    if scope='pending' and not admin then return '{"error":"access"}'; end if;
    select coalesce(jsonb_agg(to_jsonb(l) order by l.updated desc,l.id),'[]'::jsonb) into output from (
      select s.id,s.revision,s.title,s.folder,p.handle as owner,s.updated,s.status,
        (s.status='published') as "isPublic", admin as admin,
        case when s.author=actor then 'owner' else coalesce(m.permission,'viewer') end as role
      from academy.study140 s join academy.players p on p.id=s.author
      left join academy.study140_member m on m.study=s.id and m.player=actor
      where ((scope='mine' and s.author=actor) or (scope='shared' and m.player is not null)
          or (scope='public' and s.status='published') or (scope='pending' and admin and s.status='pending'))
        and ((admin and scope='pending') or not academy.blocked_pair(actor,s.author))
        and strpos(lower(s.title||' '||s.folder||' '||p.handle),lower(left(coalesce(args->>'query',''),120)))>0
      order by s.updated desc,s.id limit 30 offset greatest(0,least(100000,coalesce((args->>'offset')::integer,0)))
    ) l;
    return output;
  end if;

  if action is null or action not in ('get','save','remove','share') then return '{"error":"invalid"}'; end if;
  if action='save' then
    if octet_length(book::text)>1048576 then return '{"error":"size"}'; end if;
    if jsonb_typeof(book->'title') is distinct from 'string' or char_length(t) not between 1 and 120 or char_length(f)>80
      or (book ? 'folder' and jsonb_typeof(book->'folder')<>'string')
      or jsonb_typeof(book->'chapters') is distinct from 'array' then return '{"error":"invalid"}'; end if;
    if jsonb_array_length(book->'chapters') not between 1 and 500 or exists(
      select from jsonb_array_elements(book->'chapters') c
      where jsonb_typeof(c->'title') is distinct from 'string' or char_length(c->>'title')>120
        or jsonb_typeof(c->'fen') is distinct from 'string' or char_length(c->>'fen')>160
        or jsonb_typeof(c#>'{root,kids}') is distinct from 'array'
    ) then return '{"error":"invalid"}'; end if;
  end if;
  if action<>'get' and not academy.consume('study140:'||actor,80,interval '1 minute') then return '{"error":"limit"}'; end if;
  if action='save' and sid is null and expected=0 then
    perform pg_advisory_xact_lock(140,hashtext(actor));
    if (select count(*) from academy.study140 where author=actor)>=100 then return '{"error":"limit"}'; end if;
    insert into academy.study140(author,title,folder,doc) values(actor,t,f,book) returning * into study_row;
    sid:=study_row.id;
    permission:='owner';
  else
    if action='get' then
      select * into study_row from academy.study140 where id=sid;
    else
      select * into study_row from academy.study140 where id=sid for update;
    end if;
    if not found then return '{"error":"access"}'; end if;
    if study_row.author=actor then permission:='owner';
    elsif not academy.blocked_pair(actor,study_row.author) then
      select m.permission into permission from academy.study140_member m where m.study=sid and m.player=actor;
      if permission is null and study_row.status='published' then permission:='viewer'; end if;
    end if;
    if permission is null and admin and study_row.status in ('pending','published')
       and (action='get' or (action='share' and desired in ('approve','decline'))) then permission:='viewer'; end if;
    if permission is null then return '{"error":"access"}'; end if;
    if action='get' then
      if expected=study_row.revision then return '{"unchanged":true}'; end if;
    else
      if expected is distinct from study_row.revision then return '{"error":"conflict"}'; end if;
      if action='remove' then
        if permission<>'owner' then return '{"error":"access"}'; end if;
        delete from academy.study140 where id=sid;
        return '{"removed":true}';
      elsif action='save' then
        if permission not in ('owner','editor') then return '{"error":"access"}'; end if;
        if (study_row.status in ('published','pending') or exists(select from academy.study140_member where study=sid))
           and not academy.study140_screen(book) then return '{"error":"moderation"}'; end if;
        -- Editors cannot silently publish changes to an approved study.
        update academy.study140 set title=t,folder=f,doc=book,updated=now(),revision=revision+1,
          status=case when status='published' then 'pending' else status end
          where id=sid returning * into study_row;
      elsif action='share' then
        if desired in ('approve','decline') then
          if not admin or (study_row.status<>'pending' and not (desired='decline' and study_row.status='published')) then
            return '{"error":"access"}';
          end if;
          study_row.status:=case when desired='approve' then 'published' else 'declined' end;
        elsif permission<>'owner' then return '{"error":"access"}';
        elsif desired='private' then study_row.status:='private';
        elsif desired='public' then
          if not academy.study140_screen(study_row.doc) then return '{"error":"moderation"}'; end if;
          if study_row.status<>'published' then study_row.status:='pending'; end if;
        elsif desired in ('viewer','editor','remove') then
          select id into target from academy.players where lower(handle)=lower(btrim(args->>'name')) and left(id,2)='u:';
          if target is null or target=actor then return '{"error":"player"}'; end if;
          if desired='remove' then
            delete from academy.study140_member where study=sid and player=target;
          else
            if not academy.consume('study140invite:'||actor,30,interval '1 day') then return '{"error":"limit"}'; end if;
            if academy.blocked_pair(actor,target) then return '{"error":"player"}'; end if;
            if not academy.study140_screen(study_row.doc) then return '{"error":"moderation"}'; end if;
            insert into academy.study140_member(study,player,permission) values(sid,target,desired)
              on conflict(study,player) do update set permission=excluded.permission;
          end if;
        else return '{"error":"invalid"}'; end if;
        update academy.study140 set status=study_row.status,updated=now(),revision=revision+1 where id=sid returning * into study_row;
      end if;
    end if;
  end if;
  return jsonb_build_object('id',sid,'revision',study_row.revision,'title',study_row.title,
    'folder',study_row.folder,'doc',study_row.doc,'updated',study_row.updated,'status',study_row.status,
    'owner',(select handle from academy.players where id=study_row.author),'role',permission,
    'admin',admin,'isPublic',study_row.status='published',
    'members',case when permission='owner' then coalesce((select jsonb_agg(jsonb_build_object('name',p.handle,'role',m.permission) order by p.handle)
      from academy.study140_member m join academy.players p on p.id=m.player where m.study=sid),'[]'::jsonb) else '[]'::jsonb end);
exception when invalid_text_representation or numeric_value_out_of_range then return '{"error":"invalid"}';
end $$;
revoke all on function academy.study140_api(text,jsonb) from public, anon, authenticated;
grant execute on function academy.study140_api(text,jsonb) to authenticated;
create function public.academy_study140(action text,args jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select academy.study140_api(action,args)
$$;
revoke all on function public.academy_study140(text,jsonb) from public, anon, authenticated;
grant execute on function public.academy_study140(text,jsonb) to authenticated;
notify pgrst,'reload schema';
