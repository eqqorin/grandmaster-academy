begin;
-- Synthetic confirmed user only. Roll back after the final assertion.
set local plpgsql.check_asserts=on;
do $setup$
declare
  uid uuid:=gen_random_uuid();
  legacy text:='public.academy_first_profile(text,integer)';
  current_rpc text:='public.academy_first_profile(text,integer,boolean)';
begin
  assert not has_function_privilege('anon',legacy,'execute');
  assert not has_function_privilege('authenticated',legacy,'execute');
  assert not has_function_privilege('service_role',legacy,'execute');
  assert not has_function_privilege('anon',current_rpc,'execute');
  assert has_function_privilege('authenticated',current_rpc,'execute');
  insert into auth.users(id,email,email_confirmed_at)
    values(uid,uid::text||'@example.invalid',now());
  perform set_config('request.jwt.claim.sub',uid::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated')::text,true);
  perform set_config('test.profile_handle','Age'||left(replace(uid::text,'-',''),14),true);
end $setup$;

set local role authenticated;
do $test$
declare
  handle text:=current_setting('test.profile_handle');
begin
  begin
    perform public.academy_first_profile(handle,800);
    raise exception 'Old profile RPC is still executable';
  exception when insufficient_privilege then null;
  end;
  assert public.academy_first_profile(handle,800,false) is false;
  assert public.academy_first_profile(handle,800,null) is false;
  assert public.academy_first_profile(handle,5000,true) is false;
  assert public.academy_first_profile('Guest',800,true) is false;
  assert public.academy_membership()->>'handle' is null;
  assert public.academy_first_profile(handle,800,true) is true;
  assert public.academy_membership()->>'handle'=handle;
  -- A later request cannot replace an existing profile or its rating.
  assert public.academy_first_profile(handle||'x',1600,true) is false;
  assert public.academy_membership()->>'handle'=handle;
end $test$;
reset role;
rollback;
