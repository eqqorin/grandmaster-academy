-- v285. Existing reporting RPC remains compatible with v282 callers.
set local lock_timeout='2s';
alter table academy_shorts.posts enable row level security;
alter table academy_shorts.publisher enable row level security;
alter table academy_shorts.runs enable row level security;
revoke all on academy_shorts.posts, academy_shorts.publisher, academy_shorts.runs from public, anon, authenticated;
revoke all on function public.academy_files247(text,text) from public,anon;
grant execute on function public.academy_files247(text,text) to authenticated;
alter function public.academy_files247(text,text) security invoker;
-- Narrow covering indexes for cascading game cleanup. Retain existing indexes.
create index if not exists review_counts204_game_idx on academy.review_counts204(game);
create index if not exists feedback_attempt285_idx on gm.feedback(user_id,attempt_id);
create or replace function public.academy_vitals282(op text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  today date:=(now() at time zone 'UTC')::date;
  k text; v jsonb; n int; b int; span int; response jsonb;
begin
  if auth.uid() is null or not coalesce(gma_access.valid_user(),false) then raise insufficient_privilege; end if;
  if op='report' then
    if (auth.jwt()->>'aal') is distinct from 'aal2' or not coalesce(gma_access.record_admin(),false) then raise insufficient_privilege; end if;
    if not academy.consume('vitals-report:'||auth.uid()::text,20,interval '1 minute') then raise exception 'rate limited'; end if;
    if coalesce(payload->>'days','') not in ('7','28','90') then raise invalid_parameter_value; end if;
    if payload ? 'build' and coalesce(payload->>'build','') not in ('282','284','285') then raise invalid_parameter_value; end if;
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
    or payload->>'build' not in ('282','284','285')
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
end $$;
revoke all on function public.academy_vitals282(text,jsonb) from public,anon;
grant execute on function public.academy_vitals282(text,jsonb) to authenticated;
notify pgrst,'reload schema';
