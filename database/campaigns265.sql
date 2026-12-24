-- v265. Apply after progress263 in the same transaction as the other v265 modules.
-- Private adult eligibility for learning. No ID documents, personal details or voice privileges.
create table gma_next.adults265(
 pupil uuid primary key references auth.users(id) on delete cascade,
 state text not null check(state in ('pending','approved','declined','revoked')),
 asked timestamptz not null default now(), checked timestamptz, reviewer uuid references auth.users(id) on delete set null,
 expires timestamptz, token uuid not null unique default gen_random_uuid()
);
create index adults_queue265 on gma_next.adults265(state,asked);
create function gma_next.adult265(who uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(select from academy.adult_checks131 where user_id=who and status in ('failed','revoked'))
  and not exists(select from gma_next.adults265 where pupil=who and state in ('revoked','declined'))
  and (exists(select from academy.adult_checks131 where user_id=who and status='verified' and expires_at>now())
    or exists(select from gma_next.adults265 where pupil=who and state='approved' and expires>now()))
$$;
create function gma_next.parent265(who uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from gma_access.links l join gma_access.roles r on r.person=l.adult and r.kind=l.kind and r.approved
  join gma_next.link_scopes s on s.link_id=l.id and s.revoked is null
  where l.kind='parent' and l.adult=who and l.adult_ok and l.pupil_ok)
$$;

create table gma_next.mail_config265(
 singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 sender text not null default 'Eqqorin@gmail.com' check(sender='Eqqorin@gmail.com'),
 activated timestamptz, check(not enabled or activated is not null)
);
insert into gma_next.mail_config265 default values;
create table gma_next.mail_settings265(
 pupil uuid primary key references auth.users(id) on delete cascade,
 topics text[] not null default '{}', zone text not null default 'UTC',
 destination bytea, consented timestamptz, intro timestamptz,
 blocked boolean not null default false, token uuid unique not null default gen_random_uuid(),
 updated timestamptz not null default now(),
 check(topics <@ array['start','weekly','parent','due']::text[] and cardinality(topics)<=4)
);
create table gma_next.mail_log265(
 id uuid primary key default gen_random_uuid(),
 pupil uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('welcome','game','due','weekly','parent')),
 source text not null, state text not null default 'claimed' check(state in ('claimed','sending','sent','failed','blocked','unknown','cancelled')),
 reserved timestamptz not null default now(), attempted timestamptz, done timestamptz,
 unique(pupil,kind,source)
);
create index mail_recent265 on gma_next.mail_log265(pupil,reserved desc);
create index mail_load265 on gma_next.mail_log265(reserved desc);
create index mail_enabled265 on gma_next.mail_settings265(updated) where not blocked and cardinality(topics)>0;
create function gma_next.mailbox265(who uuid) returns text language sql stable set search_path='' as $$
 select lower(u.email) from auth.users u where u.id=who and u.email_confirmed_at is not null
 and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
 and length(u.email)<=254 and u.email ~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+[.][^[:space:]@<>,;]+$'
$$;
create function gma_next.stop_mail265(who uuid,blocked_now boolean default false) returns void
language plpgsql set search_path='' as $$
begin
 update gma_next.mail_settings265 set topics='{}',destination=null,consented=null,updated=now(),
  blocked=blocked or blocked_now,token=gen_random_uuid() where pupil=who;
 update gma_next.mail_log265 set state='cancelled',done=now() where pupil=who and state='claimed';
end $$;
create function public.academy_campaigns265(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); address text; ok boolean; parent_ok boolean; pref gma_next.mail_settings265; opts text[]; tz text;
begin
 if me is null or not gma_access.valid_user() or (args->>'owner')::uuid is distinct from me or octet_length(args::text)>800 then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,26501));
 address:=gma_next.mailbox265(me);
 ok:=address is not null and gma_next.adult265(me);
 parent_ok:=ok and gma_next.parent265(me);
 select * into pref from gma_next.mail_settings265 where pupil=me;
 if cardinality(pref.topics)>0 and (not ok or pref.destination is distinct from sha256(convert_to(address,'UTF8'))) then
  perform gma_next.stop_mail265(me);
 end if;
 if op='off' then perform gma_next.stop_mail265(me);
 elsif op='request' and not ok then
  if exists(select from academy.adult_checks131 where user_id=me and status in ('revoked','failed')) then raise exception 'Review unavailable';end if;
  insert into gma_next.adults265(pupil,state) values(me,'pending') on conflict(pupil) do update
   set state='pending',asked=now(),token=gen_random_uuid(),checked=null,expires=null,reviewer=null
   where (adults265.state='approved' and adults265.expires<=now()) or
     (adults265.state='declined' and adults265.checked<=now()-interval '30 days');
 elsif op='cancel' then
   delete from gma_next.adults265 where pupil=me and state='pending';
 elsif op='save' then
  if not ok or pref.blocked or jsonb_typeof(args->'topics') is distinct from 'array' or jsonb_array_length(args->'topics') not between 1 and 4 then raise insufficient_privilege;end if;
  select array_agg(distinct x order by x) into opts from jsonb_array_elements_text(args->'topics') x;
  if array_position(opts,null) is not null or not(opts <@ array['start','weekly','due','parent']::text[])
     or ('parent'=any(opts) and not parent_ok) then raise exception 'Check email topics';end if;
  tz:=args->>'zone';
  if length(tz)>64 or not exists(select from pg_catalog.pg_timezone_names where name=tz) then raise exception 'Check time zone';end if;
  insert into gma_next.mail_settings265(pupil,topics,zone,consented,intro,destination)
    values(me,opts,tz,now(),case when 'start'=any(opts) then now() end,sha256(convert_to(address,'UTF8')))
    on conflict(pupil) do update set topics=opts,zone=tz,consented=now(),updated=now(),
     intro=coalesce(mail_settings265.intro,excluded.intro),destination=excluded.destination;
  update gma_next.mail_log265 set state='cancelled',done=now() where pupil=me and state='claimed';
 elsif op is distinct from 'read' then raise exception 'Unknown preference action';end if;
 select * into pref from gma_next.mail_settings265 where pupil=me;
 return jsonb_build_object('eligible',ok,'parent',parent_ok,'pending',exists(select from gma_next.adults265 where pupil=me and state='pending'),
  'topics',case when parent_ok then coalesce(pref.topics,'{}') else array_remove(coalesce(pref.topics,'{}'),'parent') end,
  'blocked',coalesce(pref.blocked,false),'zone',pref.zone,
  'delivery',(select enabled from gma_next.mail_config265 where singleton));
end $$;
revoke all on function public.academy_campaigns265(text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_campaigns265(text,jsonb) to authenticated;

create function public.academy_eligibility265(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); who uuid; rows265 jsonb; tok uuid;
begin
 if me is null or not gma_access.valid_user() or auth.jwt()->>'aal' is distinct from 'aal2'
  or (args->>'owner')::uuid is distinct from me or not exists(select from gma_access.staff where user_id=me) then raise insufficient_privilege;end if;
 if op in ('approve','decline','revoke') then
  tok:=(args->>'token')::uuid;
  select pupil into who from gma_next.adults265 where token=tok and pupil<>me;
  if who is null then raise exception 'Request unavailable';end if;
  if op='approve' and ((args->'confirmed') is distinct from 'true'::jsonb or
    exists(select from academy.adult_checks131 where user_id=who and status in ('failed','revoked'))) then raise insufficient_privilege;end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text,26501));
  update gma_next.adults265 set state=case op when 'approve' then 'approved' when 'decline' then 'declined' else 'revoked' end,
   checked=now(),reviewer=me,expires=case when op='approve' then now()+interval '1 year' end,token=gen_random_uuid()
   where pupil=who and token=tok and state=case when op='revoke' then 'approved' else 'pending' end;
  if not found then raise exception 'Request changed';end if;
  if op<>'approve' then perform gma_next.stop_mail265(who);end if;
 elsif op is distinct from 'read' then raise exception 'Unknown action';end if;
 select coalesce(jsonb_agg(to_jsonb(q)),'[]') into rows265 from (
  select a.token,p.handle,a.state,a.asked::date as requested,a.expires::date as until_day
  from gma_next.adults265 a join academy.players p on p.id='u:'||a.pupil::text
  where a.pupil<>me and (a.state='pending' or (a.state='approved' and a.expires>now()))
  order by (a.state='pending') desc,a.asked,a.token limit 100) q;
 return jsonb_build_object('rows',rows265,'delivery',(select enabled from gma_next.mail_config265 where singleton));
end $$;
revoke all on function public.academy_eligibility265(text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_eligibility265(text,jsonb) to authenticated;

-- An opaque, rotating bearer can only switch mail off. Never disclose if it matched.
create function public.academy_unsubscribe265(ticket uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare who uuid;
begin
 select pupil into who from gma_next.mail_settings265 where token=ticket;
 if who is not null then
  perform pg_advisory_xact_lock(hashtextextended(who::text,26501));
  if exists(select from gma_next.mail_settings265 where pupil=who and token=ticket) then perform gma_next.stop_mail265(who);end if;
 end if;
 return true;
end $$;
revoke all on function public.academy_unsubscribe265(uuid) from public;
grant execute on function public.academy_unsubscribe265(uuid) to anon,authenticated;
 
-- Select from current records at dispatch time. No recipient list or copied PGNs.
create function gma_next.candidate265(who uuid,claim uuid default null)
returns table(kind text,source text,priority int)
language sql stable set search_path='' set timezone='UTC' as $$
 with recipient as (
  select s.*,now() at time zone s.zone as local_now
  from gma_next.mail_settings265 s join gma_next.mail_config265 k on k.singleton and k.enabled
  where s.pupil=who and not s.blocked and cardinality(s.topics)>0
   and s.consented is not null and gma_next.adult265(s.pupil)
   and s.destination=sha256(convert_to(gma_next.mailbox265(s.pupil),'UTF8'))
   and extract(hour from now() at time zone s.zone) between 9 and 18
   and (select count(*) from gma_next.mail_log265 j where j.pupil=s.pupil
      and j.id is distinct from claim and j.state not in ('cancelled','failed')
      and j.reserved>now()-interval '168 hours')<2
   and not exists(select from gma_next.mail_log265 j where j.pupil=s.pupil and j.id is distinct from claim
      and j.state not in ('cancelled','failed') and j.reserved>now()-interval '20 hours')
 ), choices as (
  select 'due'::text as label,c.game_id::text as item,1 as ord from recipient r
   join gma_next.transfer_checks c on c.pupil=r.pupil and c.outcome is null and c.started is null
   where 'due'=any(r.topics) and c.opens<=now() and c.closes>now()+interval '1 hour'
  union all select 'parent',to_char(r.local_now-interval '1 month','YYYY-MM'),2 from recipient r
   where 'parent'=any(r.topics) and extract(day from r.local_now)<=5
   and gma_next.parent265(who)
  union all select 'welcome','first',3 from recipient r where 'start'=any(r.topics)
   and r.intro>now()-interval '24 hours' and not exists(select from gm.lesson_progress where user_id=who and completed_at is not null)
   and not exists(select from gma_access.results where pupil=who)
   and not exists(select from gm.attempts where user_id=who)
   and not exists(select from gm.activity246 where owner=who and kind='review')
  union all select 'game','first',4 from recipient r where 'start'=any(r.topics)
   and r.intro<=now()-interval '24 hours' and r.intro>now()-interval '48 hours'
   and not exists(select from gm.games where user_id=who and mode='import')
   and not exists(select from gm.activity246 where owner=who and kind='review')
  union all select 'weekly',to_char(r.local_now,'IYYY-IW'),5 from recipient r
   where 'weekly'=any(r.topics) and r.consented<=now()-interval '168 hours'
    and extract(isodow from r.local_now) in (1,2,3)
    and (select count(distinct (a.stamp at time zone r.zone)::date) from (
      select attempted_at as stamp from gm.attempts where user_id=who and attempted_at>=now()-interval '168 hours'
      union all select received from gm.activity246 where owner=who and kind='review' and received>=now()-interval '168 hours'
      union all select completed_at from gm.lesson_progress where user_id=who and completed_at>=now()-interval '168 hours'
    )a)>=2
 )
 select c.label,c.item,c.ord from choices c where not exists(select from gma_next.mail_log265 j where j.pupil=who
  and j.id is distinct from claim and j.kind=c.label and j.source=c.item) order by c.ord,c.item limit 1
$$;

-- Service-only. No delivery until both this switch and the dedicated sender are enabled.
create function public.academy_mail_worker265(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare j gma_next.mail_log265; target uuid; token_id uuid; action text; offer record; address text;
begin
 if op is null or op not in ('take','confirm','finish') then raise exception 'Unsupported mail operation';end if;
 perform pg_advisory_xact_lock(265,119);
 if op<>'finish' and not exists(select from gma_next.mail_config265 where singleton and enabled and sender='Eqqorin@gmail.com') then return null;end if;
 if op='take' then
  update gma_next.mail_log265 set state=case when state='sending' then 'unknown' else 'cancelled' end,done=now()
   where state in ('claimed','sending') and reserved<now()-interval '10 minutes';
  if (select count(*) from gma_next.mail_log265 where reserved>now()-interval '24 hours')>=40 then return null;end if;
  select s.pupil into target from gma_next.mail_settings265 s
   cross join lateral gma_next.candidate265(s.pupil) c where not s.blocked and cardinality(s.topics)>0
   order by c.priority,s.updated,s.pupil limit 1;
  if target is null then return null;end if;
  perform pg_advisory_xact_lock(hashtextextended(target::text,26501));
  select * into offer from gma_next.candidate265(target);
  if not found then return null;end if;
  insert into gma_next.mail_log265(pupil,kind,source) values(target,offer.kind,offer.source) on conflict do nothing returning * into j;
  if not found then return null;end if;
  return jsonb_build_object('id',j.id);
 end if;
 select pupil into target from gma_next.mail_log265 where id=(args->>'id')::uuid;
 if target is null then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended(target::text,26501));
 select * into j from gma_next.mail_log265 where id=(args->>'id')::uuid for update;
 if op='confirm' then
  if j.state is distinct from 'claimed' then return null;end if;
  if j.reserved<now()-interval '2 minutes' or not exists(select from gma_next.candidate265(target,j.id) c
       where j.kind=c.kind and j.source=c.source) then
   update gma_next.mail_log265 set state='cancelled',done=now() where id=j.id;return null;
  end if;
  address:=gma_next.mailbox265(target);
  select token into token_id from gma_next.mail_settings265 where pupil=target;
  if address is null or token_id is null then return null;end if;
  update gma_next.mail_log265 set state='sending',attempted=now() where id=j.id;
  return jsonb_build_object('id',j.id,'kind',j.kind,'recipient',address,'token',token_id);
 end if;
 action:=args->>'state';
 if action is null or action not in ('sent','failed','blocked','unknown') or j.state is distinct from 'sending' then return null;end if;
 update gma_next.mail_log265 set state=action,done=now() where id=j.id;
 if action='blocked' then perform gma_next.stop_mail265(target,true);end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.academy_mail_worker265(text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_mail_worker265(text,jsonb) to service_role;

alter table gma_next.mail_config265 enable row level security;
alter table gma_next.adults265 enable row level security;
alter table gma_next.mail_settings265 enable row level security;
alter table gma_next.mail_log265 enable row level security;
revoke all on gma_next.mail_config265,gma_next.adults265,gma_next.mail_settings265,gma_next.mail_log265 from public,anon,authenticated,service_role;
revoke all on function gma_next.adult265(uuid),gma_next.parent265(uuid),gma_next.mailbox265(uuid),gma_next.stop_mail265(uuid,boolean),gma_next.candidate265(uuid,uuid) from public,anon,authenticated,service_role;
