-- No identities or game IDs in wait samples. Only a genuine match transition counts.
create table academy.wait_samples (
  matched timestamptz not null default clock_timestamp(),
  seconds integer not null, inc integer not null, rated boolean not null,
  elapsed integer not null check(elapsed>=0)
);
create index wait_sample_time on academy.wait_samples(matched);
create table academy.open_challenges (
  player text primary key references academy.players(id) on delete cascade
);
alter table academy.wait_samples enable row level security;
alter table academy.open_challenges enable row level security;
revoke all on academy.wait_samples,academy.open_challenges from public,anon,authenticated;
create policy private_samples on academy.wait_samples for all to anon,authenticated using(false) with check(false);
create policy private_challenges on academy.open_challenges for all to anon,authenticated using(false) with check(false);

create function academy.measure_wait85() returns trigger language plpgsql
security definer set search_path='' as $$
begin
  insert into academy.wait_samples(seconds,inc,rated,elapsed)
  values(old.seconds,old.inc,old.rated,greatest(0,round(extract(epoch from new.stamp-old.stamp))::integer));
  delete from academy.wait_samples where matched<now()-interval '7 days';
  return new;
end $$;
revoke all on function academy.measure_wait85() from public,anon,authenticated;
create trigger queue_paired85 after update of b on academy.games for each row
 when(old.kind='queue' and old.b is null and new.b is not null and old.result is null
      and new.result is null and new.w<>new.b)
 execute function academy.measure_wait85();

-- Use the same verified identity, visibility and advisory lock as live matchmaking.
create function public.academy_match85(task text, search_id uuid default null, recipient text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor text:='u:'||auth.uid()::text;
  me text:=public.academy_membership()->>'handle';
  mine academy.games; candidate academy.games;
  social jsonb; response jsonb; target text;
begin
  if me is null then raise exception 'Sign in';end if;
  if not academy.consume('match85:'||actor,24,interval '1 minute') then return '{"error":"limit"}'; end if;
  if task in ('allow','deny') then
    if task='allow' then insert into academy.open_challenges values(actor) on conflict do nothing;
    else delete from academy.open_challenges where player=actor;end if;
    return jsonb_build_object('allow',task='allow');
  end if;
  if task='pair' then
    -- Only the newer waiter can switch to the older game. Preserve the original
    -- waiter's clock until pairing and never switch a player who has moved.
    perform pg_advisory_xact_lock(918251);
    select * into mine from academy.games where id=search_id and w=actor and kind='queue'
      and rated and seconds<86400 and result is null and b is null and reserved is null
      and stamp>clock_timestamp()-interval '2 minutes' for update;
    if not found then return '{}'::jsonb;end if;
    select g.* into candidate from academy.games g
      join academy.clock_ratings a on a.player=g.w and a.pool=academy.clock_pool(g.seconds,g.inc)
      join academy.clock_ratings b on b.player=actor and b.pool=a.pool
      where g.w<>actor and g.b is null and g.result is null and g.kind='queue' and g.reserved is null
      and g.rated and g.seconds=mine.seconds and g.inc=mine.inc
      and (g.stamp,g.id)<(mine.stamp,mine.id) and g.stamp>clock_timestamp()-interval '2 minutes'
      and abs(a.rating-b.rating)<=200+5*extract(epoch from now()-g.stamp)
      order by abs(a.rating-b.rating),g.stamp limit 1 for update of g;
    if not found then return '{}'::jsonb;end if;
    mine.result:='cancelled';mine.reason:='Paired';
    perform academy.save_game(mine);
    if random()<0.5 then candidate.b:=candidate.w;candidate.w:=actor;
    else candidate.b:=actor;end if;
    candidate.stamp:=clock_timestamp();
    perform academy.save_game(candidate);
    return jsonb_build_object('id',candidate.id);
  end if;
  if task='challenge' then
    if recipient is null or char_length(recipient)>20 or not academy.consume('direct85:'||actor,5,interval '10 minutes')
      then return '{"error":"limit"}';end if;
    perform pg_advisory_xact_lock(918251);
  elsif task is distinct from 'desk' then raise exception 'Invalid request';end if;
  social:=public.academy_social(actor,'activity','{}');
  with available as (
    select p.id,p.handle from jsonb_to_recordset(social->'people') as r(handle text,friend boolean,away boolean)
      join academy.players p on p.handle=r.handle
      left join academy.open_challenges opt on opt.player=p.id
    where r.away is false and (r.friend or opt.player is not null) and p.id<>actor
      and not exists(select from academy.games g where g.result is null and g.seconds<86400 and
        p.id in(g.w,g.b,g.reserved) and (g.b is not null or g.stamp>clock_timestamp()-
        case when g.kind='queue' then interval '2 minutes' else interval '30 minutes' end))
  ) select coalesce(jsonb_agg(handle order by handle),'[]'),max(id) filter(where handle=recipient)
      into response,target from available;
  if task='desk' then
    return jsonb_build_object('allow',exists(select from academy.open_challenges where player=actor),
      'available',response,'waits',coalesce((select jsonb_agg(to_jsonb(t)) from (
        select seconds,inc,rated,count(*) as samples,percentile_disc(0.5) within group(order by elapsed) as median
        from academy.wait_samples where matched>now()-interval '7 days'
        group by seconds,inc,rated having count(*)>=5 order by count(*) desc limit 80
      ) t),'[]'));
  end if;
  if target is null or not academy.consume('friend-invite:'||target,10,interval '1 hour')
    then return '{"error":"unavailable"}';end if;
  -- Create and reserve in one transaction. No usable public link escapes first.
  response:=public.academy_play(actor,'friend','{"seconds":600,"inc":0,"rated":false}');
  update academy.games set reserved=target,version=version+1 where id=(response->>'id')::uuid
    and w=actor and kind='friend' and b is null and reserved is null and result is null;
  if not found then raise exception 'Unavailable';end if;
  return jsonb_build_object('id',response->>'id');
end $$;
revoke all on function public.academy_match85(text,uuid,text) from public,anon,authenticated;
grant execute on function public.academy_match85(text,uuid,text) to authenticated;
