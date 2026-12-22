-- Install after link.sql. Only the project owner runs this code. No API grants.
create schema if not exists academy_feed;
revoke all on schema academy_feed from public,anon,authenticated,service_role;
create table if not exists academy_feed.config (
  singleton boolean primary key default true check(singleton),
  active_since timestamptz,
  last_hook_check timestamptz,
  last_worker timestamptz,
  worker_status text,
  cooldown timestamptz
);
insert into academy_feed.config(singleton) values(true) on conflict do nothing;
create table if not exists academy_feed.checks (
  source text primary key check(source in ('youtube','reddit','tiktok','facebook')),
  last_attempt timestamptz not null default now(),
  last_success timestamptz,
  status text not null check(status in ('ok','unavailable','incomplete')),
  entries int
);
create table if not exists academy_feed.jobs (
  url text primary key,
  source text not null check(source in ('youtube','reddit','tiktok','facebook')),
  published timestamptz not null,
  first_seen timestamptz not null default now(),
  state text not null default 'pending' check(state in ('pending','sending','posted','review')),
  attempts integer not null default 0,
  after_time timestamptz not null default now(),
  last_try timestamptz,
  discord_id text unique,
  check (url is not distinct from academy.feed_link138(source,url)),
  check ((state='posted')=(discord_id is not null))
);
create index if not exists social_due on academy_feed.jobs(after_time) where state='pending';
create table if not exists academy_feed.tickets(
  ticket uuid primary key default gen_random_uuid(),
  expires timestamptz not null default now()+interval '90 seconds',
  check_only boolean not null
);
revoke all on all tables in schema academy_feed from public,anon,authenticated,service_role;
alter table academy_feed.config enable row level security;
alter table academy_feed.checks enable row level security;
alter table academy_feed.jobs enable row level security;
alter table academy_feed.tickets enable row level security;

-- The owner-only watcher verifies publication in the platform UI. Only an
-- allowlisted canonical URL reaches Discord. Never store captions or HTML.
create or replace function academy_feed.observe(
  platform text, account text, permalink text, published_at timestamptz, public_confirmed boolean
) returns text language plpgsql security invoker set search_path='' as $$
declare
  cutoff timestamptz;
  canonical text;
  written int;
begin
  select active_since into cutoff from academy_feed.config where singleton;
  if cutoff is null then return 'disabled'; end if;
  if public_confirmed is not true or published_at is null or not isfinite(published_at)
     or published_at>now() or published_at<=cutoff or published_at<now()-interval '48 hours'
     then return 'ineligible'; end if;
  if (case platform
        when 'youtube' then account='UCk6eLU5cVu47zjjFteuAOIA'
        when 'tiktok' then lower(account)='@eqqorin'
        when 'facebook' then account='61597943518795'
        when 'reddit' then lower(account)='u/russellalexn'
        else false end) is not true then return 'wrong_account'; end if;
  canonical := academy.feed_link138(platform,permalink);
  if canonical is null then return 'unsupported'; end if;
  insert into academy_feed.jobs(url,source,published) values(canonical,platform,published_at)
    on conflict(url) do nothing;
  get diagnostics written = row_count;
  return case when written=1 then 'queued' else 'duplicate' end;
end $$;

create or replace function academy_feed.record_check(platform text, outcome text, observed int)
returns void language sql security invoker set search_path='' as $$
  insert into academy_feed.checks as c(source,last_attempt,last_success,status,entries)
    values(platform,now(),case when outcome='ok' then now() end,outcome,observed)
    on conflict(source) do update set last_attempt=now(),
    last_success=coalesce(excluded.last_success,c.last_success),
    status=excluded.status,entries=excluded.entries;
$$;

-- Parse only the official fixed feed fetched by the worker. Editing a title
-- or description does not count as publishing a new video.
create or replace function academy_feed.youtube(body text, dry_run boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  doc xml;
  owner constant text := 'UCk6eLU5cVu47zjjFteuAOIA';
  r record;
  checked int:=0;
  queued int:=0;
begin
  if body is null or octet_length(body)>1048576 or body ~* '<!(DOCTYPE|ENTITY)' then
    raise exception 'Invalid Atom input';
  end if;
  doc := xmlparse(document body);
  if not xpath_exists('/*[local-name()="feed"]/*[local-name()="author"]/*[local-name()="uri" and text()="https://www.youtube.com/channel/UCk6eLU5cVu47zjjFteuAOIA"]',doc) then
    raise exception 'Unexpected feed';
  end if;
  for r in
    select * from xmltable(
      xmlnamespaces('http://www.w3.org/2005/Atom' as a,'http://www.youtube.com/xml/schemas/2015' as yt),
      '/a:feed/a:entry' passing doc columns
        channel text path 'yt:channelId',
        video text path 'yt:videoId',
        released timestamptz path 'a:published')
  loop
    if r.channel=owner and r.video ~ '^[A-Za-z0-9_-]{11}$' and r.released is not null then
      checked:=checked+1;
      if dry_run is false then
        if academy_feed.observe('youtube',owner,'https://www.youtube.com/watch?v='||r.video,r.released,true)='queued'
          then queued:=queued+1; end if;
      end if;
    end if;
  end loop;
  if checked=0 then raise exception 'No confirmed entries'; end if;
  perform academy_feed.record_check('youtube','ok',checked);
  return jsonb_build_object('entries',checked,'queued',queued);
end $$;

-- A single-use, short-lived ticket authorizes exactly one wake-up. The
-- project key and webhook are never copied into the pg_net request queue.
create or replace function academy_feed.wake(check_only boolean default true)
returns bigint language plpgsql security invoker set search_path='' as $$
declare
  nonce uuid;
  req bigint;
begin
  if check_only is null then raise exception 'Mode required'; end if;
  if not check_only and (select active_since from academy_feed.config where singleton) is null then
    return null;
  end if;
  delete from academy_feed.tickets where expires<now();
  insert into academy_feed.tickets(check_only) values(check_only) returning ticket into nonce;
  select net.http_post(
    url:='https://oernkxmknkwxsiibtqbn.supabase.co/functions/v1/academy-social-relay',
    headers:=jsonb_build_object('Content-Type','application/json','x-feed-ticket',nonce),
    body:='{}'::jsonb, timeout_milliseconds:=30000) into req;
  return req;
end $$;
create or replace function academy_feed.claim()
returns table(source text,url text)
language plpgsql security invoker set search_path='' as $$
begin
  if not pg_try_advisory_xact_lock(138,518) then return; end if;
  update academy_feed.jobs as j set state='review'
    where (j.state='sending' and last_try<now()-interval '3 minutes')
       or (j.state='pending' and (published<now()-interval '48 hours' or attempts>=6));
  if not exists(select from academy_feed.config where active_since is not null
     and (cooldown is null or cooldown<=now())) then return; end if;
  if exists(select from academy_feed.jobs where state='sending') then return; end if;
  return query
    update academy_feed.jobs as j set state='sending',last_try=now(),attempts=attempts+1
    where j.url=(select x.url from academy_feed.jobs x, academy_feed.config c
      where x.state='pending' and x.after_time<=now() and x.published<=now()
      and x.published>c.active_since order by x.published,x.url limit 1 for update of x skip locked)
    returning j.source,j.url;
end $$;

create or replace function academy_feed.finish(link text, result text, message text, pause_s int)
returns void language plpgsql security invoker set search_path='' as $$
declare
  until_at timestamptz:=now()+make_interval(secs=>greatest(coalesce(pause_s,60),1));
begin
  if result='posted' and message ~ '^[1-9][0-9]{0,19}$' then
    update academy_feed.jobs set state='posted',discord_id=message where url=link and state='sending';
  elsif result='retry' then
    update academy_feed.jobs set state='pending',after_time=until_at where url=link and state='sending';
    if found then update academy_feed.config set cooldown=until_at; end if;
  else
    update academy_feed.jobs set state='review' where url=link and state='sending';
  end if;
end $$;
revoke all on all functions in schema academy_feed from public,anon,authenticated,service_role;
