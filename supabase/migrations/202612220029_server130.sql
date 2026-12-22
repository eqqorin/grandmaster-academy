-- Database counters only. No SQL text, game IDs, session keys or player data.
create table academy.server_samples130 (
  sampled timestamptz primary key default now(),
  reset_at timestamptz, backends integer not null, busy integer not null, blocked integer not null,
  transactions bigint not null, rollbacks bigint not null, hits bigint not null,
  reads bigint not null, deadlocks bigint not null
);
alter table academy.server_samples130 enable row level security;
revoke all on academy.server_samples130 from public,anon,authenticated,service_role;

create function academy.measure130() returns void language plpgsql set search_path='' as $$
begin
  insert into academy.server_samples130(reset_at,backends,busy,blocked,transactions,rollbacks,hits,reads,deadlocks)
  select d.stats_reset,d.numbackends,
    count(*) filter(where a.state='active' and a.pid<>pg_backend_pid()),
    count(*) filter(where a.wait_event_type='Lock'),
    d.xact_commit+d.xact_rollback,d.xact_rollback,d.blks_hit,d.blks_read,d.deadlocks
  from pg_stat_database d left join pg_stat_activity a on a.datid=d.datid and a.backend_type='client backend'
  where d.datname=current_database()
  group by d.stats_reset,d.numbackends,d.xact_commit,d.xact_rollback,d.blks_hit,d.blks_read,d.deadlocks
  on conflict do nothing;
  delete from academy.server_samples130 where sampled<now()-interval '24 hours';
end $$;
revoke all on function academy.measure130() from public,anon,authenticated,service_role;

create function public.academy_server130() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  latest academy.server_samples130%rowtype;
  base academy.server_samples130%rowtype;
  span numeric;
  output jsonb;
begin
  if not exists(
    select from academy.dashboard_admins d join auth.users u on u.id=d.user_id
    join auth.sessions s on s.user_id=u.id
    where d.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
      and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
  ) then raise insufficient_privilege; end if;
  select * into latest from academy.server_samples130 order by sampled desc limit 1;
  select * into base from academy.server_samples130 where sampled>=latest.sampled-interval '15 minutes 30 seconds'
    and sampled<latest.sampled and reset_at is not distinct from latest.reset_at
    order by sampled limit 1;
  span:=nullif(extract(epoch from latest.sampled-base.sampled),0);
  select jsonb_build_object(
    'sample',latest.sampled,'age',floor(extract(epoch from now()-latest.sampled)),
    'clients',latest.backends,'busy',latest.busy,'blocked',latest.blocked,
    'maxClients',current_setting('max_connections')::int,
    'peak',(select max(backends) from academy.server_samples130 where sampled>=now()-interval '24 hours'),
    'span',round(span),'tps',round((latest.transactions-base.transactions)/span,2),
    'rollbacks',latest.rollbacks-base.rollbacks,'deadlocks',latest.deadlocks-base.deadlocks,
    'hitPct',round(100.0*(latest.hits-base.hits)/nullif(latest.hits-base.hits+latest.reads-base.reads,0),1),
    'dbBytes',pg_database_size(current_database()),
    'series',(select coalesce(jsonb_agg(t.backends order by t.sampled),'[]'::jsonb)
      from (select sampled,backends from academy.server_samples130
            where sampled>now()-interval '60 minutes' order by sampled desc limit 60) t),
    'pending',count(*),'stalled',count(*) filter(where q.attempt>=6 and q.ready_at<=now()),
    'oldest',floor(extract(epoch from now()-min(q.queued_at))),
    'lastScanTick',(select max(r.end_time) from cron.job_run_details r
      join cron.job j on j.jobid=r.jobid where j.jobname='academy-fair-worker129' and r.status='succeeded'
      and r.start_time>now()-interval '1 day')
  ) into output from academy.fair_queue129 q;
  return output;
end $$;
revoke all on function public.academy_server130() from public,anon,authenticated,service_role;
grant execute on function public.academy_server130() to authenticated;
select academy.measure130();
notify pgrst,'reload schema';
select cron.schedule('academy-monitor130','* * * * *','select academy.measure130()');
