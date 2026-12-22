-- Keep the legal sample only for the lifetime of a leased scan. The game
-- tuple version is checked under a shared lock before trusting any checkpoint.
alter table academy.fair_queue129
  add column selected_plies smallint[],
  add column game_version text;

create index fair_ready130 on academy.fair_queue129(ready_at,queued_at) where attempt<6;

create or replace function public.fair_worker129(ticket uuid,result jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  q academy.fair_queue129%rowtype;
  record_moves text[];
  version_now text;
  entry jsonb;
  ply int;
  prev int:=20;
  receipt uuid;
  batch int;
  n int;
  steps int;
  seat text;
  stats jsonb;
  k text;
  merged jsonb;
  checked int; matched int; critical int; hits int;
begin
  select * into q from academy.fair_queue129 a where a.ticket=$1 and a.ready_at>now()
    and a.claimed=(result is not null) for update;
  if not found then return 'false'::jsonb; end if;
  select e.moves,g.xmin::text into record_moves,version_now from academy.fair_eligible129 e
    join academy.games g on g.id=e.id where e.id=q.game_id for share of g;
  if not found then
    delete from academy.fair_queue129 where game_id=q.game_id;
    return 'false'::jsonb;
  end if;
  if q.game_version is not null and q.game_version<>version_now then
    -- A changed game starts over. Never combine counts from different revisions.
    update academy.fair_queue129 set game_version=null,selected_plies=null,counts='{}',
      total=null,done=0,attempt=0,claimed=false,ticket=null,ready_at=now()
      where game_id=q.game_id;
    return 'false'::jsonb;
  end if;
  batch:=1;
  if result is null then
    receipt:=gen_random_uuid();
    update academy.fair_queue129 set ticket=receipt,claimed=true,game_version=version_now,
      ready_at=now()+interval '45 seconds' * (1<<least(q.attempt-1,5))
      where game_id=q.game_id;
    return jsonb_build_object('plan',q.selected_plies,'moves',record_moves,'offset',q.done,'limit',batch,'receipt',receipt,
      'budget',case q.attempt when 1 then 0 when 2 then 32000 when 3 then 16000 else 8000 end);
  end if;
  -- The previous worker can still finish an in-flight comparison without a plan.
  if result?'plan' then
    if q.selected_plies is not null or jsonb_typeof(result->'plan') is distinct from 'array'
       or octet_length(result::text)>680 then raise invalid_parameter_value; end if;
    q.selected_plies:='{}';
    for entry in select value from jsonb_array_elements(result->'plan') loop
      if entry::text!~'^-?[0-9]{2,3}$' then raise invalid_parameter_value; end if;
      ply:=abs(entry::text::int);
      if ply<=prev or ply>cardinality(record_moves) then raise invalid_parameter_value; end if;
      prev:=ply;
      q.selected_plies:=array_append(q.selected_plies,entry::text::smallint);
    end loop;
    result:=result-'plan';
  end if;
  if jsonb_typeof(result) is distinct from 'object' or octet_length(result::text)>400 or
     result->'depth' is distinct from '9'::jsonb or
     not (result ?& array['total','processed','white','black']) or
     result-array['depth','total','processed','white','black']<>'{}'::jsonb or
     (result->'total')::text!~'^[0-9]{1,2}$' or (result->'processed')::text!~'^[0-2]$'
    then raise invalid_parameter_value; end if;
  n:=(result->>'total')::int;
  steps:=(result->>'processed')::int;
  if (q.selected_plies is not null and cardinality(q.selected_plies)<>n) or
    n>least(36,cardinality(record_moves)-20) or n<q.done or
    (q.total is not null and q.total<>n) or steps<>least(batch,n-q.done)
    then raise invalid_parameter_value; end if;
  foreach seat in array array['white','black'] loop
    stats:=result->seat;
    if jsonb_typeof(stats) is distinct from 'object' or
       not(stats ?& array['checked','matched','critical','criticalMatched']) or
       stats-array['checked','matched','critical','criticalMatched']<>'{}'::jsonb or
       exists(select from jsonb_each(stats) where value::text!~'^[0-2]$')
      then raise invalid_parameter_value; end if;
    checked:=(stats->>'checked')::int;
    matched:=(stats->>'matched')::int;
    critical:=(stats->>'critical')::int;
    hits:=(stats->>'criticalMatched')::int;
    if matched>checked or critical>checked or hits>least(critical,matched) or critical-hits>checked-matched
      then raise invalid_parameter_value; end if;
    merged:='{}'::jsonb;
    foreach k in array array['checked','matched','critical','criticalMatched'] loop
      merged:=merged||jsonb_build_object(k,coalesce((q.counts->seat->>k)::int,0)+(stats->>k)::int);
    end loop;
    if (merged->>'checked')::int>least(18,(cardinality(record_moves)+case when seat='white' then 1 else 0 end)/2-10)
      then raise invalid_parameter_value; end if;
    q.counts:=q.counts||jsonb_build_object(seat,merged);
  end loop;
  if (result->'white'->>'checked')::int+(result->'black'->>'checked')::int>steps
    then raise invalid_parameter_value; end if;
  if q.done+steps=n then
    insert into academy.fair_checks126(game_id,scanned_at,white_stats,black_stats)
      values(q.game_id,clock_timestamp(),q.counts->'white',q.counts->'black') on conflict do nothing;
    delete from academy.fair_queue129 where game_id=q.game_id;
  else
    update academy.fair_queue129 set done=q.done+steps,total=n,counts=q.counts,selected_plies=q.selected_plies,
      attempt=0,ready_at=now(),ticket=null,claimed=false where game_id=q.game_id;
    perform academy.fair_send129(q.game_id);
  end if;
  return 'true'::jsonb;
end $$;
revoke all on function public.fair_worker129(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.fair_worker129(uuid,jsonb) to service_role;
notify pgrst,'reload schema';
