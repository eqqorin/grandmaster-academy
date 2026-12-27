-- P1 snapshot before, during each hold, and after recovery. Export aggregates only.
-- pg_stat_statements must be installed and visible in this session's search path.
begin read only;
set local statement_timeout='5s';
select clock_timestamp() as captured_at,current_setting('max_connections')::int as max_connections,
  count(*) filter(where backend_type='client backend') as cluster_clients,
  count(*) filter(where backend_type='client backend' and state='active') as active_clients,
  count(*) filter(where wait_event_type='Lock') as lock_waits,
  count(*) filter(where state='idle in transaction') as idle_in_transaction
from pg_stat_activity;
select backend_type,state,wait_event_type,wait_event,count(*) as sessions
from pg_stat_activity where datname=current_database()
group by 1,2,3,4 order by 5 desc;
select schemaname,relname,seq_scan,idx_scan,n_live_tup,n_dead_tup,last_autoanalyze
from pg_stat_user_tables
where schemaname in ('gm','public') and relname in
  ('games','lesson_progress','feedback','academy_progress','activity246','review_plans289','first_mates');
select to_regclass('pg_stat_statements') as visible_statement_stats;
-- If null, stop above and use Dashboard Query Performance. Never reset shared stats.
select clock_timestamp() as captured_at,userid,dbid,toplevel,queryid,
  case when query ilike '%academy_sync246%' then 'sync'
       when query ilike '%academy_records245%' then 'coach_inputs'
       when query ilike '%academy_progress%' then 'progress'
       when query ilike '%academy_plan289%' then 'plans'
       when query ilike '%first_mates%' then 'medals'
       else 'related_sql' end as operation,
  calls,total_exec_time,rows,shared_blks_hit,shared_blks_read,temp_blks_written
from pg_stat_statements
where dbid=(select oid from pg_database where datname=current_database())
  and query ~* '(academy_sync246|academy_records245|academy_progress|academy_plan289|first_mates|gm\.(games|lesson_progress|feedback|activity246))'
  and query not ilike '%pg_stat_statements%'
order by total_exec_time desc;
rollback;
