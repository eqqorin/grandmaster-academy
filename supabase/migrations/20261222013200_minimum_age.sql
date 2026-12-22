-- Only the three-argument profile endpoint is available to app clients.
-- Existing profiles never call this RPC on sign-in. No birthday is collected.
revoke execute on function public.academy_first_profile(text,integer)
  from public, anon, authenticated, service_role;

create function public.academy_first_profile(
  player_name text, starting_rating integer, age_13_plus boolean
) returns boolean language plpgsql security definer set search_path='' as $$
begin
  if age_13_plus is distinct from true then return false; end if;
  -- Delegate membership, reserved-handle, name and rating checks to the
  -- original owner-only function. auth.uid() still comes from the caller.
  return public.academy_first_profile(player_name,starting_rating);
end $$;
revoke all on function public.academy_first_profile(text,integer,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.academy_first_profile(text,integer,boolean)
  to authenticated;
