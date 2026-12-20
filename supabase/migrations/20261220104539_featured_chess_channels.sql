-- A small editorial list. Never store embed markup, external URLs, stream
-- keys or names of the administrators in a publicly readable table.
create table public.academy_channels (
  slot smallint primary key check(slot between 1 and 24),
  platform text not null,
  channel text not null,
  label text not null check (char_length(trim(label)) between 2 and 64 and label !~ '[[:cntrl:]<>]'),
  unique(platform,channel),
  constraint academy_public_stream_id check (
    (platform = 'twitch' and channel ~ '^[a-z0-9_]{1,25}$') or
    (platform = 'kick' and channel ~ '^[a-z0-9_-]{1,40}$') or
    (platform = 'youtube' and channel ~ '^[A-Za-z0-9_-]{11}$') or
    (platform = 'vimeo' and channel ~ '^[0-9]{5,12}$')
  )
);
alter table public.academy_channels enable row level security;
revoke all on public.academy_channels from public, anon, authenticated;
grant select on public.academy_channels to anon, authenticated;
grant insert,delete on public.academy_channels to authenticated;
create policy channels_read on public.academy_channels for select to anon, authenticated using (true);

create function academy.can_manage_streams() returns boolean
  language sql stable security definer set search_path = ''
  as $$
    select exists (
      select from academy.dashboard_admins a
      join auth.users u on u.id=a.user_id
      where a.user_id=auth.uid() and u.email_confirmed_at is not null
    )
  $$;
revoke all on function academy.can_manage_streams() from public,anon,authenticated;
grant execute on function academy.can_manage_streams() to authenticated;
create policy channels_add on public.academy_channels for insert to authenticated
  with check ((select academy.can_manage_streams()));
create policy channels_remove on public.academy_channels for delete to authenticated
  using ((select academy.can_manage_streams()));

insert into public.academy_channels (slot,platform,channel,label) values
  (1,'kick','gmhikaru','Hikaru Nakamura'),
  (2,'twitch','annacramling','Anna Cramling'),
  (3,'twitch','chessbrah','chessbrah'),
  (4,'twitch','gothamchess','GothamChess'),
  (5,'youtube','XtaEnxG2lbg','GothamChess · Winning your first games'),
  (6,'youtube','-1S6va5adWQ','Saint Louis Chess Club · 2026 US Championship replay'),
  (7,'youtube','TGGwcsw5KUc','chessbrah · Habits for 1300–1400');
