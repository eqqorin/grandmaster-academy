-- Per-browser, per-session consent. No subscriptions are created by signup.
create schema academy_push;
revoke all on schema academy_push from public, anon, authenticated;
grant usage on schema academy_push to authenticated;
alter default privileges in schema academy_push revoke execute on functions from public,anon,authenticated;

create table academy_push.config (
 singleton boolean primary key default true check(singleton),
 public_key text, last_broadcast timestamptz, last_nonce uuid
);
insert into academy_push.config default values;
create table academy_push.devices (
 id uuid primary key default gen_random_uuid(),
 player text not null references academy.players(id) on delete cascade,
 sid uuid not null references auth.sessions(id) on delete cascade,
 endpoint text unique not null, keys jsonb not null,
 topics text[] not null, enabled boolean not null default true,
 quiet boolean not null, starts time not null, ends time not null, zone text not null,
 updated timestamptz not null default now()
);
create index push_player118 on academy_push.devices(player);
create index push_session118 on academy_push.devices(sid);
create table academy_push.outbox (
 id uuid primary key default gen_random_uuid(),
 device uuid not null references academy_push.devices(id) on delete cascade,
 kind text not null, actor text, ref text not null, dedupe text not null,
 created timestamptz not null default now(), expires timestamptz not null,
 available timestamptz default now(), attempts integer not null default 0,
 title text, body text,
 unique(device,kind,dedupe)
);
create index push_due118 on academy_push.outbox(available) where available is not null;
create index push_recent118 on academy_push.outbox(device,kind,created desc);
create index push_cleanup118 on academy_push.outbox(created);
alter table academy_push.devices enable row level security;
alter table academy_push.outbox enable row level security;
alter table academy_push.config enable row level security;
revoke all on all tables in schema academy_push from public,anon,authenticated;

create function academy_push.admin_topic(k text) returns boolean language sql immutable set search_path='' as $$
 select k in ('registration','application','test','ticket')
$$;
create function academy_push.allowed(d academy_push.devices,k text,a text) returns boolean
 language sql stable set search_path='' as $$
 select d.enabled and k=any(d.topics)
   and (a is null or (a<>d.player and not academy.blocked_pair(d.player,a)))
   and (not academy_push.admin_topic(k) or exists(select from academy.dashboard_admins where 'u:'||user_id=d.player))
   and exists(select from auth.users u join auth.sessions s on s.user_id=u.id
     where s.id=d.sid and 'u:'||u.id=d.player and u.email_confirmed_at is not null
       and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now()))
$$;
create function academy_push.awake(d academy_push.devices,at_time timestamptz) returns boolean
 language sql stable set search_path='' as $$
 select not d.quiet or case when d.starts<d.ends then t<d.starts or t>=d.ends
     else t<d.starts and t>=d.ends end
 from (select (at_time at time zone d.zone)::time t) clock118
$$;
-- The dispatch migration replaces the no-network implementation.
create function academy_push.wake() returns void language plpgsql set search_path='' as $$ begin return; end $$;
create function academy_push.current118(kind text,player text,actor text,ref text,dedupe text) returns boolean
 language plpgsql set search_path='' as $$ begin return true; end $$;

create function academy_push.emit(kind text,target text,actor text,ref text,dedupe text,ttl int)
returns void language plpgsql security definer set search_path='' as $$
declare
 delay int:=case $1 when 'search' then 900 when 'challenge' then 60 when 'dm' then 45
   when 'friend' then 120 when 'overtaken' then 3600 when 'youtube' then 3600
   when 'registration' then 30 when 'ticket' then 20 when 'application' then 20
   when 'test' then 20 when 'support' then 15 else 0 end;
begin
 if $5 is null or length($5)>160 or $6<=0 then return; end if;
 insert into academy_push.outbox(device,kind,actor,ref,dedupe,expires)
 select d.id,$1,$3,left(coalesce($4,''),80),$5,now()+make_interval(secs=>least($6,86400))
 from academy_push.devices d
 where ($2=d.player or $2='*' or ($2='admin' and academy_push.admin_topic($1)))
   and d.enabled and $1=any(d.topics) and academy_push.allowed(d,$1,$3)
   and (delay=0 or not exists(
     select from academy_push.outbox o where o.device=d.id and o.kind=$1
       and o.created>now()-make_interval(secs=>delay)
       and ($1<>'dm' or o.actor is not distinct from $3)))
 on conflict do nothing;
 if found then perform academy_push.wake(); end if;
exception when others then
 -- An unavailable notification worker must never roll back a game or signup.
 raise warning 'Push enqueue deferred or skipped (%)',sqlstate;
end $$;

-- Claim leases prevent duplicate sends from overlapping workers. Stale
-- alerts expire without contacting a push service. Device preferences are
-- checked again here, including if a user edits them while an alert is queued.
create function academy_push.take118() returns jsonb language plpgsql set search_path='' as $$
declare
 o academy_push.outbox; d academy_push.devices; batch jsonb:='[]';
 local_time timestamp; resume_at timestamptz; expires_at timestamptz;
begin
 for o in select * from academy_push.outbox where available<=now()
    order by available,created limit 30 for update skip locked
 loop
   update academy_push.outbox set available=null where id=o.id;
   if o.expires<=now() or o.attempts>=3 then continue;end if;
   select * into d from academy_push.devices where id=o.device;
   if not found or not academy_push.allowed(d,o.kind,o.actor) then continue;end if;
   expires_at:=o.expires;
   if d.quiet then
     local_time:=now() at time zone d.zone;
     if not academy_push.awake(d,now()) then
       resume_at:=((local_time::date+case when local_time::time>=d.ends then 1 else 0 end)+d.ends) at time zone d.zone;
       if resume_at<o.expires then
         update academy_push.outbox set available=greatest(resume_at,now()+interval '1 minute') where id=o.id;
       end if;
       continue;
     end if;
     -- Do not let a provider hold a notification into the next quiet window.
     expires_at:=least(o.expires,((local_time::date+case when local_time::time>=d.starts then 1 else 0 end)+d.starts) at time zone d.zone);
   end if;
   if expires_at<=now()+interval '1 second' or
     not coalesce(academy_push.current118(o.kind,d.player,o.actor,o.ref,o.dedupe),false) then continue;end if;
   update academy_push.outbox set available=now()+interval '75 seconds',attempts=attempts+1 where id=o.id;
   batch:=batch||jsonb_build_object('id',o.id,'attempt',o.attempts+1,'device',d.id,
    'endpoint',d.endpoint,'keys',d.keys,'kind',o.kind,'ref',o.ref,'title',o.title,'body',o.body,
    'expires',floor(extract(epoch from expires_at)*1000)::bigint);
 end loop;
 return batch;
end $$;

create function academy_push.finish118(results jsonb) returns void language plpgsql set search_path='' as $$
declare item record;
begin
 for item in select * from jsonb_to_recordset(results) as t(id uuid,attempt int,status int)
 loop
   if item.status in (404,410) then
     delete from academy_push.devices d using academy_push.outbox o
       where o.device=d.id and o.id=item.id and o.attempts=item.attempt and d.updated<=o.created;
   end if;
   update academy_push.outbox set available=case
     when attempts<3 and (item.status in (0,408,429) or item.status>=500)
       then now()+make_interval(secs=>case when item.status=429 then 300 else 60*attempts end)
     else null end
   where id=item.id and attempts=item.attempt;
 end loop;
end $$;

create function academy_push.settings(op text,payload jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare
 who uuid:=auth.uid(); me text:='u:'||who; sess uuid; manager boolean;
 ep text:=coalesce(payload->>'endpoint',''); d academy_push.devices;
 sub jsonb:=payload->'subscription'; choices text[]; zone_name text;
 label text; message text; nonce uuid; n int; audience int;
begin
 select s.id into sess from auth.users u join auth.sessions s on s.user_id=u.id
   join academy.players p on p.id='u:'||u.id
 where u.id=who and s.id::text=auth.jwt()->>'session_id' and p.handle is not null
   and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false)
   and (u.banned_until is null or u.banned_until<=now());
 if sess is null then raise insufficient_privilege; end if;
 if op is null or op not in ('settings','save','disable','broadcast') or
   jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>6400 then raise invalid_parameter_value; end if;
 manager:=exists(select from academy.dashboard_admins where user_id=who);
 if op='disable' then
   delete from academy_push.devices where endpoint=ep and player=me;
   return '{"disabled":true}';
 end if;
 if not academy.consume('push118:'||me,60,interval '1 minute') then return '{"error":"limit"}';end if;
 if op='broadcast' then
   if not manager then raise insufficient_privilege;end if;
   label:=btrim(payload->>'title');message:=btrim(payload->>'body');
   if payload->'confirm' is distinct from 'true'::jsonb or coalesce(payload->>'nonce','') !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
     or coalesce(length(label),0) not between 1 and 60 or coalesce(length(message),0) not between 1 and 180
     or jsonb_typeof(payload->'title')<>'string' or jsonb_typeof(payload->'body')<>'string'
     or label ~ '[[:cntrl:]]' or message ~ '[[:cntrl:]]' then return '{"error":"confirm"}';end if;
   nonce:=(payload->>'nonce')::uuid;
   update academy_push.config set last_broadcast=now(),last_nonce=nonce
     where last_nonce is distinct from nonce and (last_broadcast is null or last_broadcast<=now()-interval '1 hour');
   if not found then return '{"error":"cooldown"}';end if;
   perform academy_push.emit('announcement','*',me,'',nonce::text,43200);
   update academy_push.outbox set title=label,body=message
     where kind='announcement' and dedupe=nonce::text and actor=me and created=now();
   get diagnostics n=row_count;
   return jsonb_build_object('queued',n);
 elsif op='save' then
   if (select public_key from academy_push.config) is null then return '{"error":"unavailable"}';end if;
   ep:=sub->>'endpoint';
   if coalesce(length(ep),0) not between 36 and 2048
     or ep !~ '^https://(fcm\.googleapis\.com/(wp|fcm)/|updates\.push\.services\.mozilla\.com/wpush/|([a-z0-9-]+\.)*push\.apple\.com/|([a-z0-9-]+\.)+notify\.windows\.com/)[a-zA-Z0-9?&=_+%:./~-]+$'
     or coalesce(sub#>>'{keys,p256dh}','') !~ '^B[A-Za-z0-9_-]{86}$'
     or coalesce(sub#>>'{keys,auth}','') !~ '^[A-Za-z0-9_-]{22}$'
     then return '{"error":"subscription"}';end if;
   if jsonb_typeof(payload->'topics') is distinct from 'array' then return '{"error":"topics"}';end if;
   select array_agg(distinct v) into choices from jsonb_array_elements_text(payload->'topics') t(v)
    where v in ('search','challenge','match','turn','dm','friend','support','founder','youtube','chest','streak','overtaken','report','announcement')
      or (manager and academy_push.admin_topic(v));
   if coalesce(cardinality(choices),0)=0 or cardinality(choices)<>jsonb_array_length(payload->'topics') then return '{"error":"topics"}';end if;
   zone_name:=payload->>'zone';
   if jsonb_typeof(payload->'quiet') is distinct from 'boolean'
     or coalesce(payload->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or coalesce(payload->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or (payload->>'quiet'='true' and payload->>'start'=payload->>'end')
     or not exists(select from pg_catalog.pg_timezone_names where name=zone_name)
     then return '{"error":"quiet"}';end if;
   perform pg_advisory_xact_lock(hashtextextended(me,118));
   if not exists(select from academy_push.devices where player=me and endpoint=ep)
     and (select count(*) from academy_push.devices where player=me)>=8 then return '{"error":"limit"}';end if;
   insert into academy_push.devices as x(player,sid,endpoint,keys,topics,quiet,starts,ends,zone)
   values(me,sess,ep,jsonb_build_object('p256dh',sub#>>'{keys,p256dh}','auth',sub#>>'{keys,auth}'),choices,
     (payload->>'quiet')::boolean,(payload->>'start')::time,(payload->>'end')::time,zone_name)
   on conflict(endpoint) do update set sid=sess,keys=excluded.keys,topics=choices,enabled=true,
     quiet=excluded.quiet,starts=excluded.starts,ends=excluded.ends,zone=zone_name,updated=now()
     where x.player=me;
   if not found then return '{"error":"subscription"}';end if;
 end if;
 select * into d from academy_push.devices where endpoint=ep and player=me and enabled;
 if manager then select count(*) into audience from academy_push.devices x
   where x.enabled and 'announcement'=any(x.topics) and academy_push.allowed(x,'announcement',me);end if;
 return jsonb_build_object('key',(select public_key from academy_push.config),'admin',manager,
   'audience',coalesce(audience,0),'device',case when d.id is not null then
     jsonb_build_object('id',d.id,'topics',d.topics,'quiet',d.quiet,'start',to_char(d.starts,'HH24:MI'),
       'end',to_char(d.ends,'HH24:MI'),'zone',d.zone) end);
end $$;
revoke all on all functions in schema academy_push from public,anon,authenticated;
grant execute on function academy_push.settings(text,jsonb) to authenticated;
create function public.academy_push118(op text,payload jsonb default '{}') returns jsonb
 language sql security invoker set search_path='' as $$ select academy_push.settings(op,payload) $$;
revoke all on function public.academy_push118(text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_push118(text,jsonb) to authenticated;
