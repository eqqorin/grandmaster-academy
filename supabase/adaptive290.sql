-- Existing plans get a fresh grace period. Never infer missed days from last edit.
alter table public.review_plans289
 add column started_at timestamptz not null default now(),
 add column finished text[] not null default array_fill(null::text,array[7]);

create or replace function public.academy_plan289(player uuid, key289 text, caption text, lessons text[], day_no integer, checked boolean, expected integer)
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
  update public.review_plans289 set done[day_no]=checked,
    finished[day_no]=case when checked then lessons[day_no] end,versions[day_no]=expected+1,
    modified=clock_timestamp(),revision=revision+1 where owner=uid and plan_id=key289 returning * into item;
 end if;
 return to_jsonb(item);
end $$;
revoke all on function public.academy_plan289(uuid,text,text,text[],integer,boolean,integer) from public,anon;
grant execute on function public.academy_plan289(uuid,text,text,text[],integer,boolean,integer) to authenticated;
notify pgrst,'reload schema';
