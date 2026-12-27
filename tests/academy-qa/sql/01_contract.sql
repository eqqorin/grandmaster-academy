-- P0 visibility prerequisites and P1 access paths. Metadata only. Run on isolated staging.
begin read only;
set local statement_timeout='5s';
select current_user, current_setting('server_version') as version,
       current_setting('max_connections')::int as max_connections;
with desired(s,t) as (values
  ('public','first_mates'),('public','academy_progress'),('public','review_plans289'),
  ('gm','games'),('gm','feedback'),('gm','lesson_progress'),('gm','activity246'),
  ('public','games'),('public','user_progress'),('public','my_coach_patterns'))
select d.s,d.t,c.relkind,c.relrowsecurity as rls_enabled,
       (select count(*) from pg_policy p where p.polrelid=c.oid) as policy_count,
       (select string_agg(attname,', ' order by attnum) from pg_attribute a
          where a.attrelid=c.oid and attnum>0 and not attisdropped) as columns
from desired d left join pg_namespace n on n.nspname=d.s
left join pg_class c on c.relnamespace=n.oid and c.relname=d.t order by 1,2;
select schemaname,tablename,indexname,indexdef from pg_indexes
where (schemaname='public' and tablename in ('first_mates','academy_progress','review_plans289'))
   or (schemaname='gm' and tablename in ('games','feedback','lesson_progress','activity246'))
order by 1,2,3;
select p.proname,pg_get_function_identity_arguments(p.oid) as signature
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('academy_sync246','academy_records245','academy_save246','academy_plan289');
rollback;
