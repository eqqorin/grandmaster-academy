-- Share names only with an opted-in audience. Hidden searches remain anonymous.
alter table academy.friend_visibility add column listed boolean not null default false;
create index open_search_v69 on academy.games(stamp desc)
 where kind='queue' and b is null and reserved is null and result is null;
create index recent_visibility_v69 on academy.friend_visibility(seen desc);
alter function public.academy_social(text,text,jsonb) set schema academy;
revoke all on function academy.academy_social(text,text,jsonb) from public,anon,authenticated,service_role;

create function public.academy_social(actor text, task text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 named boolean:=false; res jsonb:='{}'; scope_name text;
begin
 if actor is null or actor !~ '^(u:[0-9a-f-]{36}|g:[a-f0-9]{64})$' then raise exception 'Access denied';end if;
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
 active_players as (
   select player from academy.friend_visibility where seen>now()-interval '100 seconds'
   union select who from academy.presence where seen>now()-interval '90 seconds'
 ),
 shown as materialized (
   select p.id,p.handle,(a.src is not null and b.src is not null) as friend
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
   select handle,friend from shown order by friend desc,handle limit 101
 )
 select jsonb_build_object('named',named,'scope',coalesce(scope_name,'hidden'),
    'people',coalesce((select jsonb_agg(to_jsonb(r) order by friend desc,handle) from roster r),'[]'),
    'queues',coalesce((select jsonb_agg(to_jsonb(t) order by friend desc,seconds>=86400,handle nulls last,seconds,inc,rated) from groups t),'[]')));
end $$;
revoke all on function public.academy_social(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_social(text,text,jsonb) to service_role;
