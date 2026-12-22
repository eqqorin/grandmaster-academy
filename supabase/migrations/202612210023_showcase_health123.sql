-- Extend the existing visibility, account and unlock checks. No client-supplied
-- badge text, font names or CSS enters a profile.
create table academy.showcase123 (
  player text primary key references academy.rewards115(player) on delete cascade,
  pins jsonb not null default '[]' check(jsonb_typeof(pins)='array' and jsonb_array_length(pins)<=3),
  color smallint not null default 0 check(color between 0 and 47),
  font smallint not null default 0 check(font between 0 and 5)
);
alter table academy.showcase123 enable row level security;
revoke all on academy.showcase123 from public,anon,authenticated;

create function academy.rewards123(op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor text:='u:'||auth.uid()::text;
  data jsonb;
  chosen jsonb;
  look academy.showcase123;
begin
  if op in ('style','showcase') then
    if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>512
      then return '{"error":"invalid"}'; end if;
    if op='style' then
      if jsonb_typeof(payload->'color') is distinct from 'number' or jsonb_typeof(payload->'font') is distinct from 'number'
        or payload->>'color' !~ '^([0-9]|[1-3][0-9]|4[0-7])$' or payload->>'font' !~ '^[0-5]$'
        then return '{"error":"invalid"}'; end if;
    else
      if jsonb_typeof(payload->'ids') is distinct from 'array' then return '{"error":"invalid"}'; end if;
      if jsonb_array_length(payload->'ids')>3 or jsonb_array_length(payload->'ids') <>
        (select count(distinct x) from jsonb_array_elements_text(payload->'ids') x)
        then return '{"error":"invalid"}'; end if;
    end if;
    data:=academy.rewards_api115('checkin','{}');
  else
    data:=academy.rewards_api115(op,payload);
  end if;
  if data is null or data?'error' or data->>'handle' is null then return data; end if;
  -- Preserve existing achievement IDs, history and deep links from Shorts.
  if data?'items' then
    data:=jsonb_set(data,'{items}',(
      select jsonb_agg(case when item->>'label' like 'YouTube %'
        then jsonb_set(item,'{label}',to_jsonb(replace(item->>'label','YouTube','Daily Sprint')))
        else item end order by pos)
      from jsonb_array_elements(data->'items') with ordinality catalog(item,pos)
    ));
  end if;
  if op='showcase' then
    select coalesce(jsonb_agg(jsonb_build_object('id',a->>'id','kind',a->>'kind',
      'name',a->>'name','label',a->>'label','goal',a->'goal') order by pin.ord),'[]')
      into chosen from jsonb_array_elements_text(payload->'ids') with ordinality pin(id,ord)
      join jsonb_array_elements(data->'items') a on a->>'id'=pin.id and a->'unlocked'='true'::jsonb;
    if jsonb_array_length(chosen)<>jsonb_array_length(payload->'ids') then return '{"error":"locked"}'; end if;
    insert into academy.showcase123(player,pins) values(actor,chosen)
      on conflict(player) do update set pins=excluded.pins;
  elsif op='style' then
    insert into academy.showcase123(player,color,font) values(actor,(payload->>'color')::smallint,(payload->>'font')::smallint)
      on conflict(player) do update set color=excluded.color,font=excluded.font;
  end if;
  if op='show' then
    select s.* into look from academy.showcase123 s join academy.players p on p.id=s.player
      where p.handle=data->>'handle';
  else
    select * into look from academy.showcase123 where player=actor;
  end if;
  if found then
    return data||jsonb_build_object('pins',look.pins,'style',jsonb_build_object('color',look.color,'font',look.font));
  end if;
  return data;
end $$;
revoke all on function academy.rewards123(text,jsonb) from public,anon;
grant execute on function academy.rewards123(text,jsonb) to authenticated;
create or replace function public.academy_rewards115(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select academy.rewards123(op,payload) $$;
revoke all on function public.academy_rewards115(text,jsonb) from public,anon;
grant execute on function public.academy_rewards115(text,jsonb) to authenticated;

-- Bucketed operational signals only. A row never contains a user, session,
-- URL, exception, move, device, free-form message or stack trace.
create table academy.metrics123 (
  stamp timestamptz not null,
  area text not null check(area in ('home','play','puzzles','learn','community','other')),
  metric text not null check(metric in ('startup','rpc','slow','error','rejection','discard','stall','failure')),
  samples bigint not null, total_ms bigint not null, peak_ms integer not null,
  primary key(stamp,area,metric)
);
alter table academy.metrics123 enable row level security;
revoke all on academy.metrics123 from public,anon,authenticated;
create function academy.health123(op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  actor text:='u:'||uid::text;
  admin boolean;
  bucket timestamptz:=date_trunc('minute',now());
  r jsonb; result jsonb;
  cnt integer; ms integer; peak integer;
begin
  if uid is null or not exists(select from auth.users u where u.id=uid and u.email_confirmed_at is not null
    and u.deleted_at is null and not coalesce(u.is_anonymous,false)
    and (u.banned_until is null or u.banned_until<=now())) then raise insufficient_privilege; end if;
  admin:=exists(select from academy.dashboard_admins a where a.user_id=uid);
  if op='report' then
    if not admin then raise insufficient_privilege; end if;
    if not academy.consume('report123:'||actor,30,interval '1 minute') then return '{"error":"slow"}'; end if;
    select coalesce(jsonb_agg(to_jsonb(q) order by area,metric),'[]') into result from (
      select area,metric,sum(samples) as count,max(peak_ms) as peak,
        round(sum(total_ms)/sum(samples)) as avg,
        coalesce(sum(samples) filter(where stamp>bucket-interval '1 hour'),0) as recent,
        max(stamp) as last
      from academy.metrics123 where stamp>bucket-interval '24 hours' group by area,metric
    ) q;
    return jsonb_build_object('at',now(),'rows',result);
  end if;
  if op is distinct from 'batch' then raise invalid_parameter_value; end if;
  if admin or not exists(select from academy.players p where p.id=actor) then return 'false'; end if;
  if not academy.consume('metrics123:'||actor,8,interval '1 minute') then return 'false'; end if;
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>6144
    or jsonb_typeof(payload->'rows') is distinct from 'array' then return 'false'; end if;
  if jsonb_array_length(payload->'rows') not between 1 and 48 then return 'false'; end if;
  for r in select * from jsonb_array_elements(payload->'rows') loop
    if jsonb_typeof(r) is distinct from 'object' or r->>'area' is null or r->>'metric' is null
      or r->>'area' not in ('home','play','puzzles','learn','community','other')
      or r->>'metric' not in ('startup','rpc','slow','error','rejection','discard','stall','failure')
      or coalesce(r->>'count','') !~ '^[1-9][0-9]{0,2}$'
      or coalesce(r->>'ms','') !~ '^[0-9]{1,8}$' or coalesce(r->>'peak','') !~ '^[0-9]{1,5}$'
      or r - array['area','metric','count','ms','peak']::text[] <> '{}'::jsonb
      then return 'false'; end if;
    cnt:=(r->>'count')::integer; ms:=(r->>'ms')::integer; peak:=(r->>'peak')::integer;
    if peak>60000 or ms<peak or ms>cnt*peak or
      (r->>'metric' in ('error','rejection','discard','failure') and ms<>0) then return 'false'; end if;
  end loop;
  delete from academy.metrics123 where stamp<=bucket-interval '7 days';
  insert into academy.metrics123 as m(stamp,area,metric,samples,total_ms,peak_ms)
    select bucket,x->>'area',x->>'metric',sum((x->>'count')::int),sum((x->>'ms')::int),max((x->>'peak')::int)
    from jsonb_array_elements(payload->'rows') x group by 2,3 order by 2,3
    on conflict(stamp,area,metric) do update set samples=m.samples+excluded.samples,
      total_ms=m.total_ms+excluded.total_ms,peak_ms=greatest(m.peak_ms,excluded.peak_ms);
  return 'true';
end $$;
revoke all on function academy.health123(text,jsonb) from public,anon;
grant execute on function academy.health123(text,jsonb) to authenticated;
create function public.academy_health123(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select academy.health123(op,payload) $$;
revoke all on function public.academy_health123(text,jsonb) from public,anon;
grant execute on function public.academy_health123(text,jsonb) to authenticated;
