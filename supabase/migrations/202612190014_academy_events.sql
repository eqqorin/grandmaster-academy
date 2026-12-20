-- Seal the existing eligible monthly standings even if no one opens the Hall.
create function academy.seal_championships() returns void language plpgsql set search_path='' as $$
declare m date;
begin
 for m in select distinct month from academy.season_scores
   where month<date_trunc('month',now() at time zone 'UTC')::date
   except select month from academy.sealed loop
   insert into academy.sealed values(m) on conflict do nothing;
   if found then
     insert into academy.laurels select month,id,place,points from academy.season_scores where month=m and place<=10;
   end if;
 end loop;
end $$;
revoke all on function academy.seal_championships() from public,anon,authenticated;
select cron.schedule('academy-championship-seal','7 0 1 * *','select academy.seal_championships()');

create table academy.creator_lessons(
 id uuid primary key default gen_random_uuid(),
 author text not null references academy.players(id) on delete cascade,
 title text not null check(char_length(title) between 3 and 64),
 prompt text not null check(char_length(prompt) between 8 and 350),
 explanation text not null check(char_length(explanation) between 8 and 700),
 line text[] not null check(cardinality(line) between 1 and 60),
 start_ply int not null check(start_ply>=0 and start_ply<cardinality(line)),
 status text not null default 'pending' check(status in ('pending','published','declined','withdrawn')),
 submitted timestamptz not null default now(), reviewed timestamptz,
 nonce uuid not null,unique(author,nonce)
);
create index creator_queue on academy.creator_lessons(status,submitted);
alter table academy.creator_lessons enable row level security;
revoke all on academy.creator_lessons from public,anon,authenticated;

create function public.academy_events(actor text,task text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 who uuid; admin boolean:=false; named boolean:=false; response jsonb; uid uuid;
 wk date:=date_trunc('week',clock_timestamp() at time zone 'UTC')::date;
 mo date:=date_trunc('month',clock_timestamp() at time zone 'UTC')::date;
 offset_rows int:=greatest(0,least(10000,coalesce((payload->>'offset')::integer,0)));
 note text;
begin
 if actor is null or actor !~ '^(u:[0-9a-f-]{36}|g:[0-9a-f]{64})$' then raise exception 'Access denied';end if;
 if left(actor,2)='u:' then
   who:=substring(actor from 3)::uuid;
   if not exists(select from auth.users where id=who and email_confirmed_at is not null) then raise exception 'Access denied';end if;
   admin:=exists(select from academy.dashboard_admins where user_id=who);
   named:=exists(select from academy.players where id=actor and handle is not null);
 end if;
 if task='season' then
  select jsonb_build_object('month',mo,'named',named,
   'standing', (select to_jsonb(s)-'id' from academy.season_scores s where month=mo and id=actor),
   'leaders',coalesce((select jsonb_agg(jsonb_build_object('player',p.handle,'place',s.place,'points',s.points,'mine',s.id=actor) order by s.place)
      from academy.season_scores s join academy.players p using(id) where s.month=mo and s.place<=10),'[]'),
   'trophies',coalesce((select jsonb_agg(to_jsonb(t) order by month desc,place) from (
     select l.month,p.handle,l.place,l.points,l.player=actor mine from academy.laurels l join academy.players p on l.player=p.id
      where l.player=actor or l.place<=3 order by l.month desc,l.place limit 150)t),'[]')) into response;
  return response;
 elsif task='boss' then
  -- One damage point per verified, clean, first-attempt Royal Sprint solve.
  return (select jsonb_build_object('week',wk,'players',count(distinct player),'damage',count(*),
    'mine',count(*) filter(where player=actor),'named',named,'target',least(150,greatest(10,5*(
      select count(distinct player) from academy.sprint_attempts where event_day>=wk-7 and event_day<wk and status='solved'))))
     from academy.sprint_attempts where status='solved' and event_day>=wk and event_day<wk+7);
 elsif task='road' then
   return jsonb_build_object('named',named,'rating',(select rating from academy.players where id=actor),
    'games',(select count(*) from academy.games where actor in (w,b) and rated and result in ('1-0','0-1','1/2-1/2')),
    'history',coalesce((select jsonb_agg(to_jsonb(t) order by stamp desc) from (
      select stamp,moves,w=actor as white,result,rated from academy.games
      where actor in(w,b) and result in ('1-0','0-1','1/2-1/2') and cardinality(moves)>0 order by stamp desc limit 30)t),'[]'));
 elsif task='rivalries' then
   if not named then return '{"named":false,"items":[]}';end if;
   return (with games as (
     select g.id,g.stamp,case when g.w=actor then g.b else g.w end opponent,
      case when g.result='1/2-1/2' then 'D' when (g.w=actor)=(g.result='1-0') then 'W' else 'L' end outcome
      from academy.games g where actor in (g.w,g.b) and g.result in ('1-0','0-1','1/2-1/2')
   ), records as (
      select p.handle,count(*) played,max(g.stamp) stamp,
        (array_agg(g.outcome order by g.stamp desc,g.id desc))[1:5] recent,
        (array_agg(g.id order by g.stamp desc,g.id desc))[1] latest,
        count(*)filter(where outcome='W') wins,count(*)filter(where outcome='D') draws,
        count(*)filter(where outcome='L') losses
      from games g join academy.players p on p.id=g.opponent
      where not academy.blocked_pair(actor,p.id) group by p.id,p.handle
      order by played desc,stamp desc,p.handle limit 21 offset offset_rows
   ) select jsonb_build_object('named',true,'items',coalesce(jsonb_agg(to_jsonb(r) order by played desc,stamp desc,handle),'[]')) from records r);
 elsif task in ('library','mine','moderate','lesson') then
   if (task='moderate' and not admin) or (task='mine' and not named) then raise exception 'Access denied';end if;
   uid:=(payload->>'id')::uuid;
   return (with items as (
     select l.id,l.title,l.prompt,l.explanation,l.line,l.start_ply,l.status,l.submitted,p.handle,l.author=actor mine
      from academy.creator_lessons l join academy.players p on p.id=l.author
      where (task='library' and l.status='published' and not academy.blocked_pair(actor,p.id))
         or (task='lesson' and l.id=uid and l.status='published' and not academy.blocked_pair(actor,p.id))
         or (task='mine' and l.author=actor)
         or (task='moderate' and l.status='pending')
      order by l.submitted desc,l.id limit 13 offset offset_rows
   ) select jsonb_build_object('named',named,'admin',admin,'items',coalesce(jsonb_agg(to_jsonb(t) order by submitted desc,id),'[]')) from items t);
 end if;
 if who is null or not academy.consume('creator:'||actor,20,interval '1 minute') then raise exception 'Access denied';end if;
 uid:=(payload->>'id')::uuid;
 if task='submit' and named then
   if not academy.consume('lesson:'||actor,5,interval '1 day') then raise exception 'Please try again later';end if;
   insert into academy.creator_lessons(author,title,prompt,explanation,line,start_ply,nonce)
   values(actor,trim(payload->>'title'),trim(payload->>'prompt'),trim(payload->>'explanation'),
     array(select jsonb_array_elements_text(payload->'line')),(payload->>'start')::int,(payload->>'nonce')::uuid)
    on conflict(author,nonce) do nothing;
 elsif task in ('approve','decline','remove') and admin then
   update academy.creator_lessons set status=case when task='approve' then 'published' else 'declined' end,reviewed=now()
    where id=uid and status=case when task='remove' then 'published' else 'pending' end;
   if not found then raise exception 'Lesson unavailable';end if;
 elsif task='withdraw' then
   update academy.creator_lessons set status='withdrawn' where id=uid and author=actor and status in ('pending','published');
   if not found then raise exception 'Lesson unavailable';end if;
 elsif task='report_lesson' then
   select title into note from academy.creator_lessons where id=uid and status='published';
   if not found or not academy.consume('lesson-report:'||actor,5,interval '1 hour') then raise exception 'Lesson unavailable';end if;
   insert into academy.tickets(owner_key,nonce,topic,body)
   values(encode(sha256(convert_to('support-v1:'||actor,'UTF8')),'hex'),(payload->>'nonce')::uuid,'help',
   'Creator lesson report · '||uid::text||' · '||note||' · '||left(trim(payload->>'body'),500)) on conflict do nothing;
 else raise exception 'Access denied';end if;
 return '{"ok":true}';
end $$;
revoke all on function public.academy_events(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_events(text,text,jsonb) to service_role;
