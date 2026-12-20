-- Membership is verified against Auth. Never accept an actor or rating from metadata.
create table academy.reserved_handles (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 handle text not null
);
alter table academy.reserved_handles enable row level security;
revoke all on academy.reserved_handles from public, anon, authenticated;
create policy private_reservations on academy.reserved_handles for all to anon,authenticated using(false) with check(false);

create or replace function public.academy_membership()
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('verified',true,'handle',p.handle,'reserved',r.handle)
  from auth.users u left join academy.players p on p.id='u:'||u.id::text
  left join academy.reserved_handles r on r.owner_id=u.id
  where u.id=auth.uid() and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
$$;
revoke all on function public.academy_membership() from public,anon,authenticated;
grant execute on function public.academy_membership() to authenticated;

create or replace function public.academy_first_profile(player_name text, starting_rating integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if public.academy_membership() is null or starting_rating is null or starting_rating not in(400,800,1200,1600)
    or player_name is null or player_name !~ '^[a-zA-Z][a-zA-Z0-9_]{2,19}$' or lower(player_name) like 'guest%'
    or exists(select from academy.reserved_handles where lower(handle)=lower(player_name) and owner_id<>uid) then return false; end if;
 -- The unique player key and clock seed trigger commit together. No rating updates here.
 insert into academy.players(id,handle,rating) values('u:'||uid::text,player_name,starting_rating)
 on conflict do nothing;
 if not found then return false; end if;
 delete from academy.reserved_handles where owner_id=uid;
 return true;
end $$;
revoke all on function public.academy_first_profile(text,integer) from public,anon,authenticated;
grant execute on function public.academy_first_profile(text,integer) to authenticated;

-- Keep older clients from sending beta progress to a fresh profile.
alter function public.save_academy(bigint,jsonb) rename to save_academy_v81;
revoke all on function public.save_academy_v81(bigint,jsonb) from public,anon;
grant execute on function public.save_academy_v81(bigint,jsonb) to authenticated;
revoke execute on function public.academy_players(text,text,integer,text),
 public.academy_watch(text,integer), public.academy_flags(text[]),
 public.rush_board(text,text), public.sprint_board(text,text) from public,anon;
grant execute on function public.academy_players(text,text,integer,text),
 public.academy_watch(text,integer), public.academy_flags(text[]),
 public.rush_board(text,text), public.sprint_board(text,text) to authenticated;
revoke all on public.academy_channels from public,anon,authenticated;

alter table academy.presence add column away boolean not null default false;
do $update$
declare src text; marker text;
begin
 -- All old endpoints, including the deprecated guest endpoint, go through this function.
 src:=pg_get_functiondef('public.academy_play(text,text,jsonb)'::regprocedure);
 marker:=$m$if not guest then$m$;
 if position(marker in src)=0 then raise exception 'Unexpected play function';end if;
 src:=replace(src,marker,$m$if guest or not exists(select from academy.players where id=actor) then raise exception 'Sign in to match';end if;
 if not guest then$m$);
 marker:=$m$insert into academy.players(id,handle) values(actor,args->>'name') on conflict(id) do update set handle=excluded.handle;$m$;
 if position(marker in src)=0 then raise exception 'Unexpected profile assignment';end if;
 execute replace(src,marker,$m$if exists(select from academy.reserved_handles where lower(handle)=lower(args->>'name')) then raise exception 'Name already taken';end if;
     update academy.players set handle=args->>'name' where id=actor;$m$);

 src:=pg_get_functiondef('public.kingdom_state(text,text,text)'::regprocedure);
 marker:=$m$insert into academy.presence values(device,actor,now()) on conflict on constraint presence_pkey do update set who=excluded.who,seen=excluded.seen;$m$;
 if position(marker in src)=0 then raise exception 'Unexpected heartbeat definition';end if;
 execute replace(src,marker,$m$if left(actor,2)<>'u:' or not exists(select from academy.players where id=actor) then raise exception 'Invalid identity';end if;
 insert into academy.presence(device,who,seen,away) values(device,actor,now(),period='away')
   on conflict on constraint presence_pkey do update set who=excluded.who,seen=excluded.seen,away=excluded.away;
 if period='away' then period:='pulse';end if;$m$);
end $update$;

CREATE OR REPLACE FUNCTION public.academy_social(actor text, task text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 named boolean:=false; res jsonb:='{}'; scope_name text;
begin
 if actor is null or actor !~ '^u:[0-9a-f-]{36}$' then raise exception 'Access denied';end if;
 if task='listed' or task='visible' or task='hidden' then
   -- Preserve the original verification, rate limit and hide-by-deletion semantics.
   res:=academy.academy_social(actor,case when task='listed' then 'visible' else task end,'{}');
   if task<>'hidden' then
     update academy.friend_visibility set listed=(task='listed') where player=actor;
   end if;
   return res;
 end if;
 if task='friends' then
   return academy.academy_social(actor,task,payload) || jsonb_build_object('listed',
     exists(select from academy.friend_visibility where player=actor and listed));
 end if;
 if task is distinct from 'activity' then return academy.academy_social(actor,task,payload);end if;

 if left(actor,2)='u:' then
   if not exists(select from auth.users where id=substring(actor from 3)::uuid and email_confirmed_at is not null)
     then raise exception 'Access denied';end if;
   named:=exists(select from academy.players p where p.id=actor and p.handle is not null);
   if named then
     res:=academy.academy_social(actor,'ping','{}');
     select case when listed then 'listed' else 'visible' end into scope_name
       from academy.friend_visibility where player=actor;
   end if;
 end if;
 -- No account or game ids, private invitations, rematches, finished games or last-seen dates.
 -- Apply the same live and Daily search lifetimes as academy_play.
 return res || (with
 blocked as materialized (
   select dst as id from academy.connections where src=actor and blocked
   union select src from academy.connections where dst=actor and blocked
 ),
 -- Existing presence pulses continue during live play when the alert UI is quiet.
 pulses as materialized (
   select who,bool_or(not away and seen>now()-interval '65 seconds') as active
   from academy.presence where who<>actor and who like 'u:%' and seen>now()-interval '90 seconds'
     and not exists(select 1 from blocked b where b.id=who)
   group by who
 ),
 active_players as (
   select player from academy.friend_visibility where seen>now()-interval '100 seconds'
   union select who from academy.presence where seen>now()-interval '90 seconds'
 ),
 shown as materialized (
   select p.id,p.handle,(a.src is not null and b.src is not null) as friend,
     coalesce((select not active from pulses where who=p.id),false) as away
   from active_players online join academy.friend_visibility v on v.player=online.player
   join academy.players p on p.id=v.player and p.handle is not null
   join auth.users u on u.id=substring(p.id from 3)::uuid and u.email_confirmed_at is not null
   left join academy.connections a on a.src=actor and a.dst=p.id and not a.blocked
   left join academy.connections b on b.src=p.id and b.dst=actor and not b.blocked
   where named and p.id<>actor
     and (v.listed or (a.src is not null and b.src is not null))
     and not exists(select from blocked x where x.id=p.id)
 ),
 waiting as (
   select g.seconds,g.inc,g.rated,s.handle,coalesce(s.friend,false) friend,
     g.stamp + case when g.seconds>=86400 then interval '7 days' else interval '2 minutes' end as until_at
   from academy.games g left join shown s on g.w=s.id
   where g.kind='queue' and g.result is null and g.b is null and g.reserved is null and g.w<>actor
     and g.stamp>now()-case when g.seconds>=86400 then interval '7 days' else interval '2 minutes' end
     and not exists(select from blocked x where x.id=g.w)
 ),
 groups as (
   select seconds,inc,rated,handle,friend,count(*) as n,
     greatest(0,floor(extract(epoch from min(until_at)-now()))) as ttl
   from waiting group by seconds,inc,rated,handle,friend
   order by friend desc,seconds>=86400,handle nulls last,seconds,inc,rated limit 51
 ),
 roster as (
   select handle,friend,away from shown order by friend desc,handle limit 101
 )
 select jsonb_build_object('named',named,'scope',coalesce(scope_name,'hidden'),
    'availability',case when exists(select from pulses where active) or exists(select from shown where not away) then 'active'
      when exists(select from pulses) or exists(select from shown) then 'away' else 'empty' end,
    'people',coalesce((select jsonb_agg(to_jsonb(r) order by friend desc,handle) from roster r),'[]'),
    'queues',coalesce((select jsonb_agg(to_jsonb(t) order by friend desc,seconds>=86400,handle nulls last,seconds,inc,rated) from groups t),'[]')));
end $function$;
revoke all on function public.academy_social(text,text,jsonb),public.academy_play(text,text,jsonb),public.kingdom_state(text,text,text) from public,anon,authenticated;
grant execute on function public.academy_social(text,text,jsonb),public.academy_play(text,text,jsonb),public.kingdom_state(text,text,text) to service_role;
