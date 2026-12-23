CREATE OR REPLACE FUNCTION public.academy_admin_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from academy.dashboard_admins a join auth.users u on u.id=a.user_id
    join auth.sessions s on s.user_id=u.id
    where a.user_id=auth.uid() and u.email_confirmed_at is not null
      and s.id::text=auth.jwt()->>'session_id'
      and (s.not_after is null or s.not_after>now())
      and u.deleted_at is null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until<=now())) then
    return null;
  end if;
  return jsonb_build_object(
    'role','admin',
    'online',(select count(distinct who) from academy.presence where seen>now()-interval '90 seconds'),
    'members',(select count(distinct who) from academy.presence where seen>now()-interval '90 seconds' and left(who,2)='u:'),
    'profiles',(select count(*) from academy.players),
    'accounts',(select count(*) from auth.users where email_confirmed_at is not null),
    'newAccounts',(select count(*) from auth.users where email_confirmed_at>=now()-interval '24 hours'),
    'saved',(select count(*) from public.academy_progress),
    'synced',(select count(*) from public.academy_progress where modified>=now()-interval '24 hours'),
    'regions',(select coalesce(jsonb_object_agg(code,n),'{}'::jsonb) from (select code,count(*) n from academy.player_regions group by code) r),
    'playing',(select count(*) from academy.games where result is null and b is not null
       and stamp+(case when cardinality(moves)%2=0 then white_ms else black_ms end)*interval '1 millisecond'>now()),
    'waiting',(select count(*) from academy.games where kind='queue' and result is null and b is null and stamp>now()-interval '2 minutes'),
    'results',(select jsonb_build_object('total',count(*),'rated',count(*) filter(where rated),
      'today',count(*) filter(where stamp>=now()-interval '24 hours'),
      'draws',count(*) filter(where result='1/2-1/2'),
      'mates',count(*) filter(where reason='Checkmate'),
      'timeouts',count(*) filter(where reason like 'Time%'))
      from academy.games where result in ('1-0','0-1','1/2-1/2'))
  );
end $function$
;
REVOKE EXECUTE ON FUNCTION public.academy_admin_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.academy_admin_summary() TO authenticated;
