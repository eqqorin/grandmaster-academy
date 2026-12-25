-- Only the seven task descriptions and completion state are shared with the player's other devices.
create table public.review_plans289 (
 owner uuid not null references auth.users(id) on delete cascade,
 plan_id text not null check (plan_id ~ '^[a-f0-9]{64}$'),
 title text not null check (length(title) between 1 and 160),
 tasks text[] not null check (cardinality(tasks)=7),
 done boolean[] not null default array_fill(false,array[7]),
 versions integer[] not null default array_fill(0,array[7]),
 revision bigint not null default 1,
 modified timestamptz not null default clock_timestamp(),
 primary key(owner,plan_id)
);
create index review_plans289_recent on public.review_plans289(owner,modified desc);
alter table public.review_plans289 enable row level security;
revoke all on public.review_plans289 from public,anon,authenticated;
grant select on public.review_plans289 to authenticated;
create policy read_my_plans289 on public.review_plans289 for select to authenticated
 using(owner=(select auth.uid()) and (select gma_access.valid_user()));
alter publication supabase_realtime add table public.review_plans289;

-- Day 0 registers a review once. Per-day versions isolate concurrent edits,
-- and a repeated request cannot reverse a later edit after a lost response.
create function public.academy_plan289(player uuid, key289 text, caption text, lessons text[], day_no integer, checked boolean, expected integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); item public.review_plans289%rowtype;
begin
 if uid is null or player is distinct from uid or not coalesce(gma_access.valid_user(),false) then raise insufficient_privilege; end if;
 if key289 is null or key289 !~ '^[a-f0-9]{64}$' or coalesce(length(caption),0) not between 1 and 160
   or coalesce(array_ndims(lessons),0)<>1 or array_lower(lessons,1)<>1 or cardinality(lessons)<>7
   or exists(select from unnest(lessons) t where coalesce(length(t),0) not between 1 and 600)
   or day_no is null or day_no not between 0 and 7 or checked is null or expected is null or expected<0
 then raise invalid_parameter_value; end if;
 if not academy.consume('review-plan:'||uid::text,120,interval '1 minute') then raise exception 'rate limited'; end if;
 insert into public.review_plans289(owner,plan_id,title,tasks) values(uid,key289,caption,lessons)
 on conflict(owner,plan_id) do nothing;
 select * into strict item from public.review_plans289 where owner=uid and plan_id=key289 for update;
 if day_no>0 and item.versions[day_no]=expected then
  update public.review_plans289 set done[day_no]=checked,versions[day_no]=expected+1,
    modified=clock_timestamp(),revision=revision+1 where owner=uid and plan_id=key289 returning * into item;
 end if;
 return to_jsonb(item);
end $$;
revoke all on function public.academy_plan289(uuid,text,text,text[],integer,boolean,integer) from public,anon;
grant execute on function public.academy_plan289(uuid,text,text,text[],integer,boolean,integer) to authenticated;
notify pgrst,'reload schema';
