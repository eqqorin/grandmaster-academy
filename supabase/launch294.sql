-- Apply as a single transaction. Keep normal API grants, ownership and MFA checks.
set local lock_timeout='2s';
set local statement_timeout='20s';

-- Small referencing tables. A conflicting name or missing relation aborts the migration.
create index event117_host_294 on academy.event117(host);
create index pin112_author_294 on academy.pin112(author);
create index views240_test_294 on academy.views240(test);
create index welcome_messages111_pair_294 on academy.welcome_messages111(recipient,sender);
create index publisher_uid_294 on academy_shorts.publisher(uid);
create index feedback_attempt_294 on gm.feedback(user_id,attempt_id);

-- This guard can only narrow an existing policy. Keep the first-mate and support
-- routes separate because they intentionally work before registration.
do $gate$
declare target regclass;
begin
 -- The progress view inherits access checks from all four source relations.
 if not exists(select 1 from pg_class where oid='gm.curriculum_progress'::regclass
    and relkind='v' and reloptions @> array['security_invoker=true']) then
   raise exception 'Expected an invoker rights curriculum progress view';
 end if;
 foreach target in array array[
   'gm.activity246'::regclass,'gm.attempts','gm.curricula',
   'gm.enrollments','gm.feedback','gm.game_moves','gm.games','gm.lesson_progress',
   'gm.lesson_puzzles','gm.lessons','gm.profiles','gm.puzzles','gm.recall258',
   'gm.saves246','gm.subscriptions','gma_access.tasks','gma_access.results',
   'public.academy_progress','public.coach_signal255','public.review_plans289'
 ] loop
   if not (select relrowsecurity from pg_class where oid=target) then
     raise exception 'RLS must already be enabled for %',target;
   end if;
   execute format('create policy permanent_member294 on %s as restrictive for all to authenticated
     using ((select gma_access.valid_user()))
     with check ((select gma_access.valid_user()))',target);
 end loop;
end $gate$;

-- Do not silently recreate a missing endpoint with PostgreSQL default grants.
do $check$
begin
 if (select count(*) from pg_proc where oid in (
    'public.academy_quote240(text)'::regprocedure,
    'public.academy_region(text)'::regprocedure,
    'public.academy_vitals282(text,jsonb)'::regprocedure)
    and prosecdef and has_function_privilege('authenticated',oid,'EXECUTE')
    and not has_function_privilege('anon',oid,'EXECUTE'))<>3 then
   raise exception 'Unexpected RPC permissions';
 end if;
end $check$;

CREATE OR REPLACE FUNCTION public.academy_quote240(message text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not coalesce(gma_access.valid_user(),false) then raise insufficient_privilege; end if;
 if message='' then delete from academy.quotes240 where member=auth.uid();return;end if;
 if length(trim(message)) between 10 and 220 and exists(select from academy.players where id='u:'||auth.uid()::text) then
 insert into academy.quotes240(member,note) values(auth.uid(),trim(message))
 on conflict(member) do update set note=excluded.note, ticket=gen_random_uuid(),approved=false;
 else raise exception 'Invalid submission';end if;
end $function$;

CREATE OR REPLACE FUNCTION public.academy_region(selection text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare player uuid:=auth.uid();
begin
 if not coalesce(gma_access.valid_user(),false) then raise insufficient_privilege; end if;
 if player is null then raise exception 'Sign in required'; end if;
 if selection='' then
   delete from academy.player_regions where user_id=player;
 elsif selection is not null then
   insert into academy.player_regions(user_id,code) values(player,selection)
   on conflict(user_id) do update set code=excluded.code;
 end if;
 return jsonb_build_object('code',(select code from academy.player_regions where user_id=player));
end $function$;

CREATE OR REPLACE FUNCTION public.academy_vitals282(op text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today date:=(now() at time zone 'UTC')::date;
  k text; v jsonb; n int; b int; span int; response jsonb;
begin
  if auth.uid() is null or not coalesce(gma_access.valid_user(),false) then raise insufficient_privilege; end if;
  if op='report' then
    if (auth.jwt()->>'aal') is distinct from 'aal2' or not coalesce(gma_access.record_admin(),false) then raise insufficient_privilege; end if;
    if not academy.consume('vitals-report:'||auth.uid()::text,20,interval '1 minute') then raise exception 'rate limited'; end if;
    if coalesce(payload->>'days','') not in ('7','28','90') then raise invalid_parameter_value; end if;
    if payload ? 'build' and coalesce(payload->>'build','') not in ('282','284','285','286','287','288','289','290','291','292','293') then raise invalid_parameter_value; end if;
    span:=(payload->>'days')::int;
    with grouped as (
      select (day >= today-span+1) as current_period,layout,metric,bucket,sum(samples) as hits
      from academy.vitals282 where day between today-(case when span=90 then span else 2*span end)+1 and today
        and (not (payload ? 'build') or build=(payload->>'build')::int)
      group by 1,2,3,4
    ), ranked as (
      select *,sum(hits) over(partition by current_period,layout,metric order by bucket) as cumulative,
        sum(hits) over(partition by current_period,layout,metric) as total from grouped
    ), summary as (
      select current_period,layout,metric,total as samples,
        case when total>=10 then min(bucket) filter(where cumulative>=total*0.75) end as p75
      from ranked group by current_period,layout,metric,total
    )
    select coalesce(jsonb_agg(to_jsonb(s) order by current_period desc,layout,metric),'[]'::jsonb) into response from summary s;
    return jsonb_build_object('rows',response,'days',span,'asOf',today);
  end if;
  if op is distinct from 'sample' then raise invalid_parameter_value; end if;
  if exists(select from academy.dashboard_admins d where d.user_id=auth.uid()) then return 'false'; end if;
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>240
    or payload-array['layout','build','values']::text[] <> '{}'::jsonb
    or coalesce(payload->>'layout','') not in ('phone','wide')
    or jsonb_typeof(payload->'build') is distinct from 'number'
    or payload->>'build' not in ('282','284','285','286','287','288','289','290','291','292','293')
    or jsonb_typeof(payload->'values') is distinct from 'object'
    or payload->'values'='{}'::jsonb then return 'false'; end if;
  for k,v in select * from jsonb_each(payload->'values') loop
    if k not in ('lcp','inp','cls','ttfb') or jsonb_typeof(v)<>'number' or v::text !~ '^[0-9]{1,5}$'
      then return 'false'; end if;
    if v::text::int>(case when k='cls' then 5000 else 60000 end) then return 'false'; end if;
  end loop;
  if not academy.consume('vitals:'||auth.uid()::text,8,interval '1 minute') then return 'false'; end if;
  for k,v in select * from jsonb_each(payload->'values') order by key loop
    n:=v::text::int;
    b:=case k when 'cls' then 5 when 'inp' then 10 else 50 end;
    insert into academy.vitals282 as h(day,layout,build,metric,bucket)
      values(today,payload->>'layout',(payload->>'build')::smallint,k,((n+b-1)/b)*b)
      on conflict(day,layout,build,metric,bucket) do update set samples=h.samples+1;
  end loop;
  return 'true';
end $function$;

notify pgrst, 'reload schema';
