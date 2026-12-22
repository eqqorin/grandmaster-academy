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
\ir ../supabase/migrations/202612220030_fair_plan130.sql
-- Checkpoint a sample and reclaim it with the next lease. No actual network.
do $$
declare
  gid uuid:=gen_random_uuid();
  nonce uuid:=gen_random_uuid();
  job jsonb;
  c jsonb:='{"checked":0,"matched":0,"critical":0,"criticalMatched":0}';
  payload jsonb;
begin
  insert into academy.games(id,w,b,stamp,result,rated,moves)
    values(gid,player126(1),player126(2),now(),'1-0',true,array_fill('e2e4'::text,array[32]));
  insert into academy.fair_queue129(game_id,ticket,ready_at,attempt) values(gid,nonce,now()+interval '45 seconds',1);
  job:=public.fair_worker129(nonce,null);
  assert job->'plan'='null';
  payload:=jsonb_build_object('depth',9,'processed',1,'total',2,'white',c,'black',c);
  begin
    perform public.fair_worker129((job->>'receipt')::uuid,payload||'{"plan":[22,21]}'::jsonb);
    raise exception 'Out-of-order plan accepted';
  exception when invalid_parameter_value then null;end;
  assert public.fair_worker129((job->>'receipt')::uuid,payload||'{"plan":[21,-22]}'::jsonb)='true';
  assert public.fair_worker129(nonce,null)='false';
  select ticket into nonce from academy.fair_queue129 where game_id=gid;
  job:=public.fair_worker129(nonce,null);
  assert job->'plan'='[21,-22]' and job->>'offset'='1';
  assert public.fair_worker129((job->>'receipt')::uuid,payload)='true';
  assert not exists(select from academy.fair_queue129 where game_id=gid);
  assert exists(select from academy.fair_checks126 where game_id=gid and white_stats=c and black_stats=c);
end $$;
