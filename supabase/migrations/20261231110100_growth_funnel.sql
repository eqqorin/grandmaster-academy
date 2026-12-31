begin;
-- A bounded set of daily counters, never one row per player or device.
create table public.growth_funnel (
  day date not null,
  event text not null check (event in ('importer_used','review_completed','comeback_won','share_clicked','guest_converted')),
  prior smallint not null check (prior between 0 and 15),
  total bigint not null check (total > 0),
  primary key(day,event,prior)
);
alter table public.growth_funnel enable row level security;
revoke all on public.growth_funnel from public, anon, authenticated;
grant select on public.growth_funnel to service_role;
create function public.track_growth(p_event text,p_prior integer default 0)
returns void language plpgsql security definer set search_path='' as $$
declare bit_value int := case p_event
  when 'importer_used' then 1 when 'review_completed' then 2
  when 'comeback_won' then 4 when 'share_clicked' then 8 when 'guest_converted' then 16 end;
begin
  if bit_value is null or p_prior is null or p_prior not between 0 and 15 or (p_prior & bit_value) <> 0
    then raise exception 'Invalid milestone' using errcode='22023'; end if;
  insert into public.growth_funnel as f(day,event,prior,total)
    values((now() at time zone 'UTC')::date,p_event,p_prior,1)
    on conflict(day,event,prior) do update set total=f.total+1;
end $$;
revoke all on function public.track_growth(text,integer) from public,anon,authenticated;
grant execute on function public.track_growth(text,integer) to anon,authenticated;
notify pgrst,'reload schema';
commit;
