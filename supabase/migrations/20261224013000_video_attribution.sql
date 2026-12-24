create table academy.video_visits228 (
  source text not null check(source in ('youtube','tiktok')),
  video text not null check(video ~ '^20[0-9]{6}_(08_mate|12_tactic|16_elo|06_lesson)$'),
  visitor uuid not null,
  seen timestamptz not null default now(),
  account uuid unique references auth.users(id) on delete cascade,
  primary key(source,video,visitor)
);
alter table academy.video_visits228 enable row level security;
revoke all on academy.video_visits228 from public, anon, authenticated;
create index video_visits228_seen on academy.video_visits228(seen);
select cron.schedule('expire-video-visits228','17 3 * * *',
  $$delete from academy.video_visits228 where seen < now()-interval '90 days'$$);

create function public.academy_video_visit228(platform text, tag text, browser_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if platform is null or platform not in ('youtube','tiktok') or browser_id is null or tag is null
     or tag !~ '^20[0-9]{6}_(08_mate|12_tactic|16_elo|06_lesson)$'
     or (platform='tiktok' and right(tag,6)='lesson') then return; end if;
  if to_date(left(tag,8),'YYYYMMDD') not between date '2026-12-23' and
    (now() at time zone 'America/Los_Angeles')::date then return; end if;
  insert into academy.video_visits228(source,video,visitor) values(platform,tag,browser_id)
  on conflict(source,video,visitor) do nothing;
exception when datetime_field_overflow then return;
end $$;
revoke all on function public.academy_video_visit228(text,text,uuid) from public;
grant execute on function public.academy_video_visit228(text,text,uuid) to anon,authenticated;

create function public.academy_video_signup228(platform text, tag text, browser_id uuid)
returns void language sql security definer set search_path='' as $$
  update academy.video_visits228 v set account=u.id
  from auth.users u
  where v.source=platform and v.video=tag and v.visitor=browser_id and v.account is null
    and u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
    and not coalesce(u.is_anonymous,false) and u.created_at>=v.seen
    and v.seen>=now()-interval '7 days'
    and not exists(select 1 from academy.video_visits228 x where x.account=u.id)
$$;
revoke all on function public.academy_video_signup228(text,text,uuid) from public,anon;
grant execute on function public.academy_video_signup228(text,text,uuid) to authenticated;

create function public.academy_video_report228()
returns table(platform text,tag text,visitors bigint,signups bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if (public.academy_admin_summary()->>'role') is distinct from 'admin' then return; end if;
  return query select source,video,count(*),count(account)
    from academy.video_visits228 where seen>=now()-interval '90 days'
    group by source,video order by video desc,source;
end $$;
revoke all on function public.academy_video_report228() from public,anon;
grant execute on function public.academy_video_report228() to authenticated;
