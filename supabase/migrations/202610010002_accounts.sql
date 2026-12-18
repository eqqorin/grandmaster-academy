-- Keep elevated routines outside the REST schema. Public wrappers run with caller rights.
alter function public.save_academy(bigint,jsonb) set schema academy;
alter function public.delete_academy_account() set schema academy;
grant usage on schema academy to authenticated;
create function public.save_academy(expected bigint, snapshot jsonb) returns bigint
language sql security invoker set search_path='' as $$
 select academy.save_academy(expected,snapshot)
$$;
create function public.delete_academy_account() returns void
language sql security invoker set search_path='' as $$
 select academy.delete_academy_account()
$$;
revoke execute on function public.save_academy(bigint,jsonb), public.delete_academy_account() from public,anon;
grant execute on function public.save_academy(bigint,jsonb), public.delete_academy_account() to authenticated;
revoke all on all tables in schema academy from public,anon,authenticated;
create policy server_only_games on academy.games for all to anon, authenticated using(false) with check(false);
create policy server_only_players on academy.players for all to anon, authenticated using(false) with check(false);
