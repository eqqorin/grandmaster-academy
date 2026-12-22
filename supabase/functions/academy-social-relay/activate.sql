-- Run once after a successful dry run. Reapplying preserves the original cutoff.
begin;
do $guard$
begin
  if not exists (
    select from academy_feed.config where singleton and worker_status in ('verified','ok')
      and last_hook_check > now()-interval '30 minutes'
      and last_worker > now()-interval '30 minutes'
  ) then raise exception 'Verify the worker and destination with a dry run first'; end if;
end $guard$;
update academy_feed.config set active_since=coalesce(active_since,clock_timestamp()) where singleton;
select cron.schedule('gma-social-138','*/5 * * * *',$task$select academy_feed.wake(false);$task$);
commit;
