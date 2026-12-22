-- One upcoming or live session. New events get new IDs so stale requests
-- cannot change another event. Only the founder sees who volunteered to play.
create table academy.event117(
 singleton boolean primary key default true check(singleton),
 id uuid not null unique default gen_random_uuid(),
 host text not null references academy.players(id) on delete cascade,
 starts timestamptz not null,
 ends timestamptz not null check(ends>starts and ends<=starts+interval '2 hours')
);
create table academy.guests117(
 event uuid not null references academy.event117(id) on delete cascade,
 player text not null references academy.players(id) on delete cascade,
 joined timestamptz not null default clock_timestamp(),
 primary key(event,player)
);
alter table academy.event117 enable row level security;
alter table academy.guests117 enable row level security;
revoke all on academy.event117,academy.guests117 from public,anon,authenticated;

create function academy.club117(op text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 who uuid:=auth.uid();
 me text:='u:'||who::text;
 nick text;
 manager boolean;
 founder text;
 host_name text;
 is_host boolean;
 today date:=(now() at time zone 'America/Los_Angeles')::date;
 cup jsonb;
 friends jsonb;
 row117 academy.event117;
 info jsonb;
 beta jsonb;
 duration int;
 begins timestamptz;
begin
 select p.handle into nick from academy.players p join auth.users u on p.id='u:'||u.id::text
   join auth.sessions s on s.user_id=u.id and s.id::text=auth.jwt()->>'session_id'
 where u.id=who and u.email_confirmed_at is not null and u.deleted_at is null
   and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now());
 if nick is null then raise insufficient_privilege; end if;
 if op is null or op not in ('home','scores','session','schedule','cancel','join','leave')
   or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>260 then
   raise invalid_parameter_value;
 end if;
 if not academy.consume('club117:'||me,60,interval '1 minute') then return '{"error":"limit"}';end if;
 manager:=exists(select from academy.dashboard_admins a where a.user_id=who);
 select p.id,p.handle into founder,host_name from academy.players p
   join academy.dashboard_admins a on p.id='u:'||a.user_id::text
   join auth.users u on u.id=a.user_id
 where lower(p.handle)='eqqo' and u.email_confirmed_at is not null and u.deleted_at is null
   and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
   and not academy.blocked_pair(me,p.id);
 is_host:=coalesce(manager and founder=me,false);

 if op='scores' then
   -- The same mode, deadline and Pacific calendar as the Weekly Cup.
   select jsonb_build_object('date',today,'name',nick,'founder',host_name,'host',is_host,
     'mine',max(r.score) filter(where r.player=me),'target',max(r.score) filter(where r.player=founder))
     into cup from academy.rush_runs r
     where r.player in (me,founder) and r.mode='3' and r.phase='mixed'
       and least(r.ended,r.deadline)>=(today::timestamp at time zone 'America/Los_Angeles')
       and least(r.ended,r.deadline)<=now();
   with mutual as (
     select p.id,p.handle from academy.connections c
     join academy.connections d on d.src=c.dst and d.dst=me and not d.blocked
     join academy.players p on p.id=c.dst
     join auth.users u on p.id='u:'||u.id::text
     where c.src=me and not c.blocked and c.dst<>me and p.handle is not null
       and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false)
       and (u.banned_until is null or u.banned_until<=now()) and not academy.blocked_pair(me,c.dst)
   ), results as (
     select p.handle, count(g.result) played, count(*) filter(where g.result='1/2-1/2') draws,
       count(*) filter(where (g.w=me and g.result='1-0') or (g.b=me and g.result='0-1')) wins
     from mutual p left join academy.games g on ((g.w=me and g.b=p.id) or (g.b=me and g.w=p.id))
       and g.result in ('1-0','0-1','1/2-1/2') and cardinality(g.moves)>0
     group by p.handle
   ) select coalesce(jsonb_agg(to_jsonb(r) order by (r.played-r.wins)*2-r.draws desc,r.played desc,lower(r.handle)),'[]')
     into friends from results r;
   return cup||jsonb_build_object('friends',friends);
 end if;
 if op in ('schedule','cancel') and not is_host then raise insufficient_privilege; end if;
 if op='schedule' then
   if payload->>'minutes' is null or payload->>'minutes' not in ('15','30','60','90','120')
     or coalesce(payload->>'starts','') !~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$'
     then return '{"error":"date"}'; end if;
   begins:=(payload->>'starts')::timestamptz;
   duration:=(payload->>'minutes')::int;
   if begins<now() or begins>now()+interval '90 days' then return '{"error":"date"}'; end if;
   delete from academy.event117 where ends<=now();
   insert into academy.event117(host,starts,ends) values(me,begins,begins+make_interval(mins=>duration))
      on conflict(singleton) do nothing;
   if not found then return '{"error":"conflict"}'; end if;
 elsif op='cancel' then
   delete from academy.event117 where id::text=payload->>'event' and host=me;
   if not found then return '{"error":"expired"}';end if;
 elsif op in ('join','leave') then
   if is_host then return '{"error":"invalid"}'; end if;
   select * into row117 from academy.event117 where host=founder and ends>now() and id::text=payload->>'event' for update;
   if not found then return '{"error":"expired"}';end if;
   if op='join' then
     insert into academy.guests117(event,player) values(row117.id,me) on conflict do nothing;
   else
     delete from academy.guests117 where event=row117.id and player=me;
   end if;
 end if;
 select * into row117 from academy.event117 where host=founder and ends>now();
 if found then
   info:=jsonb_build_object('id',row117.id,'starts',row117.starts,'ends',row117.ends,'live',now()>=row117.starts,
      'joined',exists(select from academy.guests117 j where j.event=row117.id and j.player=me));
   if is_host and op<>'home' then
     info:=info||jsonb_build_object('players',(select coalesce(jsonb_agg(p.handle order by j.joined,p.handle),'[]')
       from academy.guests117 j join academy.players p on p.id=j.player
       join auth.users u on p.id='u:'||u.id::text
       where j.event=row117.id and p.handle is not null and not academy.blocked_pair(me,j.player)
         and u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
         and (u.banned_until is null or u.banned_until<=now())));
   end if;
 end if;
 if op='home' then
   if manager then
     return jsonb_build_object('event',info,'admin',true,'host',is_host,
       'tickets',(select count(*) from academy.tickets t where t.resolved is null),
       'pending',(select count(*) from academy_beta.applications a where a.status='pending'
                    and exists(select from academy_beta.cohort c where c.availability<>'full')));
   end if;
   -- Read the same eligibility and payment guard as the application form.
   beta:=academy_beta.manage('mine','{}'::jsonb);
   return jsonb_build_object('event',info,'apply',coalesce((beta->>'eligible')::boolean
     and beta->>'state'='open' and (beta->>'paidTest')::boolean and (beta->>'status') is null,false));
 end if;
 return jsonb_build_object('host',is_host,'founder',host_name,'event',info);
end $$;
revoke all on function academy.club117(text,jsonb) from public,anon,authenticated;
grant execute on function academy.club117(text,jsonb) to authenticated;
create function public.academy_club117(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select academy.club117(op,payload)$$;
revoke all on function public.academy_club117(text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_club117(text,jsonb) to authenticated;
