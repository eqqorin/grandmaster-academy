-- No user receives access by default. Provision a verified UUID separately.
create table academy.dashboard_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table academy.dashboard_admins enable row level security;
revoke all on academy.dashboard_admins from public,anon,authenticated;
create index if not exists academy_watch_active on academy.games(stamp desc)
  where kind='queue' and b is not null and result is null;

-- Optional public flags. No IP lookup or automatic location inference.
create table academy.player_regions (
 user_id uuid primary key references auth.users(id) on delete cascade,
 code text not null check(code=any(string_to_array('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW',' ')))
);
alter table academy.player_regions enable row level security;
revoke all on academy.player_regions from public,anon,authenticated;

create function public.academy_region(selection text default null) returns jsonb
language plpgsql security definer set search_path='' as $region$
declare player uuid:=auth.uid();
begin
 if player is null then raise exception 'Sign in required'; end if;
 if selection='' then
   delete from academy.player_regions where user_id=player;
 elsif selection is not null then
   insert into academy.player_regions(user_id,code) values(player,selection)
   on conflict(user_id) do update set code=excluded.code;
 end if;
 return jsonb_build_object('code',(select code from academy.player_regions where user_id=player));
end $region$;
revoke all on function public.academy_region(text) from public,anon,authenticated;
grant execute on function public.academy_region(text) to authenticated;

create function public.academy_flags(handles text[]) returns jsonb
language sql stable security definer set search_path='' as $flags$
 select coalesce(jsonb_object_agg(p.handle,r.code),'{}'::jsonb)
 from academy.players p join academy.player_regions r on p.id='u:'||r.user_id::text
 where p.handle=any(handles[1:50])
$flags$;
revoke all on function public.academy_flags(text[]) from public,anon,authenticated;
grant execute on function public.academy_flags(text[]) to anon,authenticated;

create function public.academy_admin_summary() returns jsonb
language plpgsql stable security definer set search_path='' as $admin$
begin
  if not exists (select 1 from academy.dashboard_admins a join auth.users u on u.id=a.user_id
    where a.user_id=auth.uid() and u.email_confirmed_at is not null) then
    return null;
  end if;
  return jsonb_build_object(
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
end $admin$;
revoke all on function public.academy_admin_summary() from public,anon,authenticated;
grant execute on function public.academy_admin_summary() to authenticated;

-- Only public matchmaking. Never expose room codes, account identifiers or offer state.
create function public.academy_watch(board_key text default null, page_no integer default 0)
returns jsonb language sql stable security definer set search_path='' as $watch$
with pool as (
  select g.*,encode(sha256(convert_to('spectate-v1:'||g.id::text,'UTF8')),'hex') as spectator_key,
    greatest(0,floor(extract(epoch from now()-stamp)*1000))::bigint as elapsed,
    cardinality(moves)%2=0 as white_turn
  from academy.games g
  where kind='queue' and b is not null and result is null
    and stamp+(case when cardinality(moves)%2=0 then white_ms else black_ms end)*interval '1 millisecond'>now()
), selected as (
  select * from pool where board_key is null or spectator_key=board_key
  order by stamp desc,id limit 20 offset case when board_key is null then greatest(0,page_no)::bigint*20 else 0 end
)
select jsonb_build_object('count',(select count(*) from pool),'games',coalesce(jsonb_agg(
  jsonb_build_object('key',s.spectator_key,'white',coalesce(wp.handle,'Guest'),'black',coalesce(bp.handle,'Guest'),
    'whiteRegion',wr.code,'blackRegion',br.code,
    'seconds',s.seconds,'inc',s.inc,'rated',s.rated,'ply',cardinality(s.moves),
    'whiteMs',greatest(0,s.white_ms-case when s.white_turn then s.elapsed else 0 end),
    'blackMs',greatest(0,s.black_ms-case when s.white_turn then 0 else s.elapsed end),
    'moves',case when board_key is not null then s.moves end)
    order by s.stamp desc,s.id),'[]'::jsonb))
from selected s left join academy.players wp on wp.id=s.w left join academy.players bp on bp.id=s.b
left join academy.player_regions wr on s.w='u:'||wr.user_id::text
left join academy.player_regions br on s.b='u:'||br.user_id::text
$watch$;
revoke all on function public.academy_watch(text,integer) from public,anon,authenticated;
grant execute on function public.academy_watch(text,integer) to anon,authenticated;

-- Preserve existing identity checks, heartbeat and standings.
do $patch$
declare
 body text:=pg_get_functiondef('public.kingdom_state(text,text,text)'::regprocedure);
 start_pos int:=strpos(body,'''members'',');
 end_pos int:=strpos(body,'''completed'',');
begin
 if start_pos=0 or end_pos<=start_pos or strpos(body,'where result is null and b is not null and stamp')=0 then
   raise exception 'Review changed pulse definition before migrating';
 end if;
 body:=left(body,start_pos-1)||substr(body,end_pos);
 execute replace(body,'where result is null and b is not null and stamp',
   'where kind=''queue'' and result is null and b is not null and stamp');
end $patch$;
create or replace function public.academy_community_counts() returns jsonb
language sql stable security invoker set search_path='' as $counts$
 select jsonb_build_object('unfinished',(select count(*) from academy.games where kind='queue' and b is not null and result is null
   and stamp+(case when cardinality(moves)%2=0 then white_ms else black_ms end)*interval '1 millisecond'>now()),
   'completed',(select count(*) from academy.games where result in ('1-0','0-1','1/2-1/2')))
$counts$;
