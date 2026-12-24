-- Only a random revision goes over the wire. Resolve all content through current grants.
create table public.coach_signal255 (
 coach uuid primary key references auth.users(id) on delete cascade,
 revision uuid not null default gen_random_uuid()
);
alter table public.coach_signal255 enable row level security;
revoke all on public.coach_signal255 from public, anon, authenticated;
grant select on public.coach_signal255 to authenticated;
create policy own_signal255 on public.coach_signal255 for select to authenticated
 using (coach=(select auth.uid()) and (select auth.jwt()->>'aal')='aal2');
alter publication supabase_realtime add table public.coach_signal255;

create function gma_access.signal255() returns trigger language plpgsql security definer set search_path='' as $$
declare who uuid; target uuid;
begin
 if tg_table_name='links' then
  if coalesce(new.kind,old.kind)<>'coach' then return null; end if;
  target:=coalesce(new.adult,old.adult);
 elsif tg_table_name='tasks' then
  select adult into target from gma_access.links where id=new.link and kind='coach' and adult_ok and pupil_ok;
 elsif tg_table_name='activity246' then who:=new.owner;
 elsif tg_table_name='results' then who:=new.pupil;
 elsif tg_table_name='rush_runs' then
  if new.ended is null or new.player not like 'u:%' then return null; end if;
  select pupil into who from gma_access.links where 'u:'||pupil::text=new.player and kind='coach' limit 1;
 end if;
 insert into public.coach_signal255(coach)
 select distinct l.adult from gma_access.links l where who=l.pupil and l.kind='coach' and l.adult_ok and l.pupil_ok
 union select target where target is not null and exists(select from auth.users where id=target)
 order by 1
 on conflict(coach) do update set revision=gen_random_uuid();
 return null;
exception when others then
 -- A missed signal is repaired by the next snapshot. Never interrupt practice.
 raise warning 'Coach signal skipped (%)',sqlstate;
 return null;
end $$;
revoke all on function gma_access.signal255() from public,anon,authenticated;
create trigger coach255 after insert or update or delete on gma_access.links for each row execute function gma_access.signal255();
create trigger coach255 after insert or update on gma_access.tasks for each row execute function gma_access.signal255();
create trigger coach255 after insert or update on gma_access.results for each row execute function gma_access.signal255();
create trigger coach255 after insert or update on gm.activity246 for each row when (new.kind in ('attempt','review','puzzle')) execute function gma_access.signal255();
create trigger coach255 after insert or update of ended on academy.rush_runs for each row execute function gma_access.signal255();

create function public.academy_desk255(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if op is distinct from 'read' or not gma_access.valid_user() or auth.jwt()->>'aal' is distinct from 'aal2'
 or not exists(select from gma_access.roles where person=me and kind='coach' and approved)
 then raise exception 'Verified coach required'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object(
 'id',l.id,'student',gma_access.name_of(l.pupil),'summary',gma_access.summary(l.pupil),
 'rating',p.rating,'attempts',a.n,'correct',a.good,'topic',a.topic,
 'review',r.received,'last',greatest(r.received,a.latest),
 'tasks',(select jsonb_agg(jsonb_build_object('id',t.id,'lesson',t.lesson,'due',t.due,'done',t.done is not null) order by t.done nulls first,t.due)
 from gma_access.tasks t where t.link=l.id))
 order by l.id)
 from gma_access.links l
 left join academy.players p on p.id='u:'||l.pupil::text
 left join lateral (select received from gm.activity246 where owner=l.pupil and kind='review' order by seq desc limit 1) r on true
 cross join lateral (
  select count(*) n,count(*) filter(where x.solved) good,max(x.attempted_at) latest,
  (array_agg(q.themes[1] order by x.solved,x.attempted_at desc) filter(where q.themes[1] is not null))[1] topic
  from (select solved,attempted_at,puzzle_id from gm.attempts where user_id=l.pupil order by attempted_at desc,id desc limit 20) x
  join gm.puzzles q on q.id=x.puzzle_id
 ) a
 where l.adult=me and l.kind='coach' and l.adult_ok and l.pupil_ok),'[]'::jsonb);
end $$;
revoke all on function public.academy_desk255(text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_desk255(text,jsonb) to authenticated;
