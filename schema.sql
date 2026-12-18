begin;
create table public.academy_progress (
 owner uuid primary key references auth.users(id) on delete cascade default auth.uid(),
 revision bigint not null default 1 check(revision>0),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=1000000),
 modified timestamptz not null default now()
);
alter table public.academy_progress enable row level security;
revoke all on public.academy_progress from public,anon,authenticated;
grant select on public.academy_progress to authenticated;
create policy read_self on public.academy_progress for select to authenticated using(owner=(select auth.uid()));
-- Only these functions write. Always derive the owner from the validated JWT.
create function public.save_academy(expected bigint, snapshot jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare v bigint;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if expected=0 then
 insert into public.academy_progress(payload) values(snapshot) on conflict do nothing returning revision into v;
 else
 update public.academy_progress set payload=snapshot,revision=revision+1,modified=now()
 where owner=auth.uid() and revision=expected returning revision into v;
 end if;
 if v is null then raise exception 'Revision conflict'; end if;
 return v;
end $$;
create function public.delete_academy_account() returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce((auth.jwt()->>'iat')::bigint,0)<extract(epoch from now())-600 then raise exception 'Sign in again'; end if;
 delete from auth.users where id=auth.uid();
end $$;
revoke execute on function public.save_academy(bigint,jsonb), public.delete_academy_account() from public,anon;
grant execute on function public.save_academy(bigint,jsonb), public.delete_academy_account() to authenticated;
commit;
