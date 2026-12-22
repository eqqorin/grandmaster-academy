-- In the disposable fair126 transaction, mock only scheduling and HTTP.
create role service_role nologin;
create schema cron;
create table cron.job(jobid int primary key,jobname text);
create table cron.job_run_details(jobid int,start_time timestamptz,end_time timestamptz,status text);
create function cron.schedule(text,text,text) returns bigint language sql as $$ select 1::bigint $$;
create schema net;
create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int)
returns bigint language sql as $$ select 1::bigint $$;
\ir ../supabase/migrations/202612220028_fair_worker129.sql
\ir ../supabase/migrations/202612220029_server130.sql
do $$begin
  assert not has_function_privilege('anon','public.academy_server130()','execute');
  assert not has_function_privilege('authenticated','academy.measure130()','execute');
  assert not has_table_privilege('authenticated','academy.server_samples130','select');
end $$;
set local role authenticated;
do $$
declare data jsonb; n int;
begin
  foreach n in array array[2,16,17,18,19] loop
    perform public.as126(n);
    begin perform public.academy_server130();raise exception 'Unauthorized access';
    exception when insufficient_privilege then null;end;
  end loop;
  perform public.as126(1,2);
  begin perform public.academy_server130(); raise exception 'Wrong session';
  exception when insufficient_privilege then null;end;
  perform public.as126(1);
  data:=public.academy_server130();
  assert (data->>'maxClients')::int>0 and (data->>'dbBytes')::bigint>0;
  assert jsonb_array_length(data->'series')=1 and data->'tps'='null';
  assert not(data ?| array['query','players','ticket','email']);
end $$;
reset role;
