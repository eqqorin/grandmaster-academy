create table academy.tests240(
 id int generated always as identity primary key,
 kind text not null, a int not null,b int not null, started timestamptz default now());
insert into academy.tests240(kind,a,b) values('headline',1,2);
create table academy.views240(
 visitor uuid primary key, test int references academy.tests240, arm int check(arm in (0,1)),
 device text, source text,campaign text, seen timestamptz default now(),
 member uuid unique references auth.users(id) on delete cascade,
 steps jsonb not null default '{}');
create index views240_seen on academy.views240(seen);
create table academy.quotes240(
 member uuid primary key references auth.users(id) on delete cascade,
 ticket uuid unique default gen_random_uuid(), note text not null, approved boolean default false);
alter table academy.tests240 enable row level security;
alter table academy.views240 enable row level security;
alter table academy.quotes240 enable row level security;
revoke all on academy.tests240,academy.views240,academy.quotes240 from public,anon,authenticated;
create function public.academy_landing240() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('test',(select to_jsonb(t) from academy.tests240 t order by id desc limit 1),
 'players',(select count(*) from academy.players),
 'games',(select count(*) from academy.games where result in ('1-0','0-1','1/2-1/2')),
 'puzzles',(select coalesce(sum(score),0) from academy.rush_runs where ended is not null),
 'reviews',(select count(*) from academy.review_counts204),
 'quotes',(select jsonb_agg(note) from (select note from academy.quotes240 where approved order by ticket limit 3) q))
$$;
create function public.academy_event240(v uuid, step text, tid int, variant int, screen_type text, origin text, campaign_code text)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r academy.views240%rowtype;
begin
 if step='view' then
   if screen_type in ('mobile','desktop') and origin in ('youtube','tiktok','facebook','reddit','google','direct','other')
      and campaign_code ~ '^(none|academy_chess|20[0-9]{6}_(08_mate|12_tactic|16_elo|06_lesson))$'
      and tid=(select max(id) from academy.tests240) and exists(select from academy.tests240 where id=tid and kind<>'paused') then
     insert into academy.views240(visitor,test,arm,device,source,campaign) values(v,tid,variant,screen_type,origin,campaign_code) on conflict do nothing;
   end if;
   return;
 end if;
 select * into r from academy.views240 where visitor=v and test=tid and seen>now()-interval '30 days' for update;
 if not found or r.steps ? step then return; end if;
 if step in ('verified','onboarded','trained','reviewed','return1','return7') then
   if u is null then return; end if;
   if step='verified' and r.member is null and r.seen>=now()-interval '7 days'
     and exists(select from auth.users where id=u and created_at>=r.seen and email_confirmed_at is not null and deleted_at is null and not coalesce(is_anonymous,false))
     and not exists(select from academy.views240 where member=u) then
      update academy.views240 set member=u where visitor=v;
   elsif u is distinct from r.member then return;
   end if;
   if step='onboarded' and not exists(select from academy.players where id=u) then return; end if;
   if step in ('trained','reviewed','return1','return7') and not (r.steps ? 'onboarded') then return; end if;
   if step in ('return1','return7') and floor(extract(epoch from now()-(r.steps->>'onboarded')::timestamptz)/86400)<>(case when step='return1' then 1 else 7 end) then return; end if;
 elsif step not in ('cta','puzzle','hint','solved','prompt','signup','submitted') or step is null then return;
 end if;
 update academy.views240 set steps=steps||jsonb_build_object(step,now()) where visitor=v;
end $$;
create function public.academy_quote240(message text) returns void language plpgsql security definer set search_path='' as $$
begin
 if message='' then delete from academy.quotes240 where member=auth.uid();return;end if;
 if length(trim(message)) between 10 and 220 and exists(select from academy.players where id=auth.uid()) then
 insert into academy.quotes240(member,note) values(auth.uid(),trim(message))
 on conflict(member) do update set note=excluded.note, ticket=gen_random_uuid(),approved=false;
 else raise exception 'Invalid submission';end if;
end $$;
create function public.academy_tests240(cmd jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare k text:=cmd->>'kind'; x int:=(cmd->>'a')::int; y int:=(cmd->>'b')::int;
begin
 if auth.uid() is null or not exists(select from academy.dashboard_admins where user_id=auth.uid()) then raise exception 'Admin required';end if;
 if k is not null then
   lock table academy.tests240 in share row exclusive mode;
   if (cmd->>'current')::int is distinct from (select max(id) from academy.tests240) then raise exception 'Refresh first';end if;
   if k='paused' or (k in ('headline','cta','layout') and x<>y and least(x,y)>=0 and greatest(x,y)<=(case when k='layout' then 5 else 7 end)) then
     insert into academy.tests240(kind,a,b) values(k,x,y);
   else raise exception 'Invalid variants';end if;
 end if;
 if cmd ? 'approve' then update academy.quotes240 set approved=true where ticket=(cmd->>'approve')::uuid;
 elsif cmd ? 'remove' then delete from academy.quotes240 where ticket=(cmd->>'remove')::uuid;end if;
 return jsonb_build_object('tests',(select jsonb_agg(t order by id desc) from academy.tests240 t),
 'quotes',(select jsonb_agg(jsonb_build_object('ticket',ticket,'note',note,'approved',approved)) from academy.quotes240),
 'rows',(select jsonb_agg(z) from (select test,arm,device,source,campaign,count(*) visitors,
 count(*) filter(where steps ? 'cta') cta,
 count(*) filter(where steps ? 'puzzle') puzzle,
 count(*) filter(where steps ? 'hint') hint,
 count(*) filter(where steps ? 'solved') solved,
 count(*) filter(where steps ? 'prompt') prompt,
 count(*) filter(where steps ? 'signup') signup,
 count(*) filter(where steps ? 'submitted') submitted,
 count(*) filter(where steps ? 'verified') verified,
 count(*) filter(where steps ? 'onboarded') onboarded,
 count(*) filter(where steps ? 'trained') trained,
 count(*) filter(where steps ? 'reviewed') reviewed,
 count(*) filter(where steps ? 'return1') return1,
 count(*) filter(where steps ? 'return7') return7,
 count(*) filter(where seen<=now()-interval '24 hours') mature,
 count(*) filter(where seen<=now()-interval '24 hours' and (steps->>'trained')::timestamptz<=seen+interval '24 hours') activated
 from academy.views240 where seen>=now()-interval '30 days' group by 1,2,3,4,5) z));
end $$;
revoke all on function public.academy_landing240(),public.academy_event240(uuid,text,int,int,text,text,text),public.academy_tests240(jsonb),public.academy_quote240(text) from public,anon,authenticated;
grant execute on function public.academy_landing240(),public.academy_event240(uuid,text,int,int,text,text,text) to anon,authenticated;
grant execute on function public.academy_tests240(jsonb),public.academy_quote240(text) to authenticated;
select cron.schedule('academy-retention240','13 3 * * *',$job$delete from academy.views240 where seen<now()-interval '30 days'$job$);
notify pgrst,'reload schema';