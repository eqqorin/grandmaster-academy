begin;
create table public.public_reviews (
  slug text primary key check (slug ~ '^[a-zA-Z0-9_-]{22}$'),
  pgn text not null check (octet_length(pgn) between 1 and 65536),
  turning_point_fen text not null check (octet_length(turning_point_fen) between 15 and 120),
  summary_json jsonb not null check (
    jsonb_typeof(summary_json) = 'object' and
    summary_json ?& array['version','side','points','coach'] and
    summary_json->>'version' = '1' and summary_json->>'side' in ('w','b') and
    jsonb_typeof(summary_json->'points') = 'array' and
    jsonb_array_length(summary_json->'points') between 1 and 3 and
    octet_length(summary_json::text) <= 8192
  ),
  engine_version text not null check (length(engine_version) between 1 and 64),
  created_at timestamptz not null default now()
);
alter table public.public_reviews enable row level security;
revoke all on public.public_reviews from public, anon, authenticated, service_role;
grant insert(slug,pgn,turning_point_fen,summary_json,engine_version) on public.public_reviews to authenticated, service_role;
create policy publish_member_review on public.public_reviews for insert to authenticated
  with check ((select auth.uid()) is not null and
    coalesce((select auth.jwt())->>'is_anonymous','false') = 'false');
create policy publish_service_review on public.public_reviews for insert to service_role with check (true);

-- Invoker keeps the insert policy in force. Generating the key here avoids
-- needing SELECT ... RETURNING access, even for authenticated publishers.
create function public.publish_review(p_pgn text,p_fen text,p_summary jsonb,p_engine text)
returns text language plpgsql security invoker set search_path='' as $$
declare k text := translate(rtrim(encode(uuid_send(gen_random_uuid()),'base64'),'='),'+/','-_');
begin
  insert into public.public_reviews(slug,pgn,turning_point_fen,summary_json,engine_version)
    values(k,p_pgn,p_fen,p_summary,p_engine);
  return k;
end $$;

-- No list endpoint, direct SELECT, update or delete for any browser role.
-- Only this exact-key lookup may read through the default-deny RLS policy.
create function public.get_public_review(p_slug text)
returns jsonb language sql stable strict security definer set search_path='' as $$
  select to_jsonb(r) from public.public_reviews r
  where p_slug ~ '^[a-zA-Z0-9_-]{22}$' and r.slug = p_slug
$$;
revoke all on function public.publish_review(text,text,jsonb,text), public.get_public_review(text)
  from public,anon,authenticated,service_role;
grant execute on function public.publish_review(text,text,jsonb,text) to authenticated,service_role;
grant execute on function public.get_public_review(text) to anon,authenticated,service_role;
-- Separate from anonymous analytics. One quota counter per member, no review data.
create table public.review_coach_quota (
  member uuid primary key references auth.users(id) on delete cascade,
  day date not null, calls integer not null check (calls between 1 and 10)
);
alter table public.review_coach_quota enable row level security;
revoke all on public.review_coach_quota from public,anon,authenticated;
create function public.reserve_review_coach()
returns boolean language plpgsql security definer set search_path='' as $$
declare k uuid := auth.uid(); d date := (now() at time zone 'UTC')::date;
begin
  if k is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' then return false; end if;
  insert into public.review_coach_quota as q(member,day,calls) values(k,d,1)
  on conflict(member) do update set day=d,calls=case when q.day=d then q.calls+1 else 1 end
    where q.day<>d or q.calls<10;
  return found;
end $$;
revoke all on function public.reserve_review_coach() from public,anon,authenticated;
grant execute on function public.reserve_review_coach() to authenticated;
notify pgrst,'reload schema';
commit;
