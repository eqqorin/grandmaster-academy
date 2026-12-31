-- Shared, non-personal engine answers. No direct client access or model text.
create table public.coach_explanations (
  fen text not null check (length(fen) between 15 and 160),
  played_move text not null check (played_move ~ '^[a-h][1-8][a-h][1-8][nbrq]?$'),
  skill_tier text not null check (skill_tier in ('Beginner','Intermediate','Advanced')),
  engine_version text not null,
  answer jsonb,
  lease uuid,
  lease_until timestamptz,
  primary key (fen, played_move, skill_tier)
);
create table public.coach_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  minute_start timestamptz not null,
  minute_count int not null,
  day_start timestamptz not null,
  day_count int not null
);
alter table public.coach_limits enable row level security;
alter table public.coach_explanations enable row level security;
revoke all on public.coach_limits, public.coach_explanations from public, anon, authenticated;
grant select, insert, update on public.coach_limits, public.coach_explanations to service_role;

-- Serialize increments in Postgres across edge isolates. Charge cache hits too.
create function public.coach_quota(p_user uuid) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  t timestamptz := statement_timestamp();
  m timestamptz := date_trunc('minute',t);
  d timestamptz := date_trunc('day',t,'UTC');
begin
  insert into public.coach_limits as l values (p_user,m,1,d,1)
  on conflict (user_id) do update set
    minute_start=m, minute_count=case when l.minute_start=m then l.minute_count+1 else 1 end,
    day_start=d, day_count=case when l.day_start=d then l.day_count+1 else 1 end
  where (l.minute_start<>m or l.minute_count<12) and (l.day_start<>d or l.day_count<120);
  return found;
end $$;

-- One short renewable-by-retry lease per cache key. A second isolate gets
-- "busy" while a generation is in flight and may only read a finished answer.
create function public.coach_claim(p_fen text,p_move text,p_tier text,p_version text,p_lease uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare result jsonb;
begin
  insert into public.coach_explanations as c
    (fen,played_move,skill_tier,engine_version,lease,lease_until)
  values (p_fen,p_move,p_tier,p_version,p_lease,clock_timestamp()+interval '45 seconds')
  on conflict (fen,played_move,skill_tier) do update set
    engine_version=p_version,answer=null,lease=p_lease,lease_until=excluded.lease_until
  where c.engine_version<>p_version or
        (c.answer is null and c.lease_until<=clock_timestamp());
  if found then return '{"state":"claimed"}'::jsonb; end if;
  select answer into result from public.coach_explanations
    where fen=p_fen and played_move=p_move and skill_tier=p_tier and engine_version=p_version;
  if result is null then return '{"state":"busy"}'::jsonb; end if;
  return jsonb_build_object('state','hit','answer',result);
end $$;

create function public.coach_complete(p_fen text,p_move text,p_tier text,p_lease uuid,p_answer jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  update public.coach_explanations set answer=p_answer,lease=null,lease_until=clock_timestamp()
  where fen=p_fen and played_move=p_move and skill_tier=p_tier and lease=p_lease and answer is null;
  return found;
end $$;
revoke all on function public.coach_quota(uuid),
  public.coach_claim(text,text,text,text,uuid),public.coach_complete(text,text,text,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.coach_quota(uuid),
  public.coach_claim(text,text,text,text,uuid),public.coach_complete(text,text,text,uuid,jsonb)
  to service_role;
