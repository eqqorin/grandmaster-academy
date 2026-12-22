-- Only a newly created, verified player gets a founder connection.
-- No backfill. The existing profile RPC and its triggers run as the table owner.
create table academy.welcome_messages111 (
  recipient text primary key,
  sender text not null,
  body text not null,
  sent_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender <> recipient),
  -- Ending either follow, blocking or deleting a player also ends delivery.
  foreign key (recipient,sender) references academy.connections(src,dst) on delete cascade,
  foreign key (sender,recipient) references academy.connections(src,dst) on delete cascade
);
alter table academy.welcome_messages111 enable row level security;
revoke all on academy.welcome_messages111 from public, anon, authenticated;

create function academy.welcome_new_player111() returns trigger
language plpgsql security invoker set search_path='' as $$
declare founder text;
begin
  if new.handle is null or new.id is distinct from ('u:' || auth.uid()::text)
    or not exists (select from auth.users u where u.id=auth.uid()
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)) then
    return new;
  end if;

  -- A handle alone never designates a sender.
  select p.id into founder from academy.dashboard_admins a
    join academy.players p on p.id='u:'||a.user_id::text
    join auth.users u on u.id=a.user_id
    where lower(p.handle)='eqqo' and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false) and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now());
  if founder is null or new.id=founder then return new; end if;

  insert into academy.connections(src,dst,blocked)
    values (new.id,founder,false),(founder,new.id,false)
    on conflict (src,dst) do nothing;
  if not academy.blocked_pair(new.id,founder) then
    insert into academy.welcome_messages111(recipient,sender,body)
    values (new.id,founder,format('Hey %s, welcome to Grandmaster Academy! ♟ I’m Eqqo, the founder. I built this place because getting better at chess is more fun with friends. If you catch me online, send me a challenge. I’d love to play a game with you!',new.handle))
    on conflict (recipient) do nothing;
  end if;
  return new;
end $$;
revoke all on function academy.welcome_new_player111() from public,anon,authenticated;
create trigger welcome_new_player111 after insert on academy.players
  for each row execute function academy.welcome_new_player111();

-- This helper has no sender, recipient, or message input. Only the recipient
-- can open the message or acknowledge it, on any signed-in device.
create function academy.read_welcome111(mark_read boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  me text:='u:'||uid::text;
  result jsonb;
begin
  if uid is null then return null; end if;
  select jsonb_build_object('sender',p.handle,'body',m.body,'sent',m.sent_at,
    'unread',m.read_at is null)
    into result from academy.welcome_messages111 m
    join academy.players p on p.id=m.sender
    join auth.users u on u.id=uid
    where m.recipient=me and not academy.blocked_pair(m.recipient,m.sender)
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
  if result is not null and mark_read then
    update academy.welcome_messages111 set read_at=now()
      where recipient=me and read_at is null;
    result:=result || '{"unread":false}'::jsonb;
  end if;
  return result;
end $$;
revoke all on function academy.read_welcome111(boolean) from public,anon;
grant execute on function academy.read_welcome111(boolean) to authenticated;

create function public.academy_welcome111(mark_read boolean default false) returns jsonb
language sql security invoker set search_path='' as $$
  select academy.read_welcome111(mark_read)
$$;
revoke all on function public.academy_welcome111(boolean) from public,anon;
grant execute on function public.academy_welcome111(boolean) to authenticated;

-- Keep the existing 100 manual follows available as the founder welcomes players.
-- Narrowly replace the existing quota predicate, preserving all other social
-- actions, blocking checks and grants. Abort on an unexpected source revision.
do $patch$
declare
  definition text := pg_get_functiondef('academy.academy_social(text,text,jsonb)'::regprocedure);
  before_clause constant text := '(select count(*) from academy.connections where src=actor and not blocked)>=100';
  after_clause constant text := $quota$exists (
       select from academy.connections c
       where c.src=actor and not c.blocked
         and not exists(select from academy.welcome_messages111 w
           where (w.sender=c.src and w.recipient=c.dst) or (w.recipient=c.src and w.sender=c.dst))
       offset 99 limit 1
     )$quota$;
begin
  if array_length(string_to_array(definition,before_clause),1) is distinct from 2 then
    raise exception 'Review the manual follow predicate before applying founder welcome';
  end if;
  execute replace(definition,before_clause,after_clause);
end $patch$;
