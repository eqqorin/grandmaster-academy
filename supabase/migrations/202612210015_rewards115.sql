-- A login bonus belongs to a verified player and one Pacific calendar day.
-- This bonus is separate from saved training XP, so sync/reinstalls never add it twice.
create table academy.rewards115 (
  player text primary key references academy.players(id) on delete cascade,
  last_day date,
  streak integer not null default 0 check(streak>=0),
  best integer not null default 0 check(best>=streak),
  days integer not null default 0 check(days>=best),
  bonus integer not null default 0 check(bonus>=0),
  title text not null default '',
  frame text not null default '',
  earned text[] not null default '{}'
);
alter table academy.rewards115 enable row level security;
revoke all on academy.rewards115 from public,anon,authenticated;

create function academy.rewards_api115(op text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  actor text:='u:'||uid::text;
  today date:=(now() at time zone 'America/Los_Angeles')::date;
  nickname text; subject text; r academy.rewards115;
  checkin boolean:=false;
  games_count integer; wins_count integer; clean_count integer; rush_best integer;
  shorts integer; referrals integer; cups integer;
  category text:=payload->>'kind'; selection text:=payload->>'id';
  rewards jsonb; earned_now text[];
begin
  if uid is null then raise exception 'Sign in required';end if;
  select p.handle into nickname from academy.players p join auth.users u on p.id='u:'||u.id::text
    where p.id=actor and u.email_confirmed_at is not null and u.deleted_at is null
    and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now());
  if nickname is null then return '{"error":"unavailable"}';end if;
  if op is null or op not in ('checkin','equip','show') or jsonb_typeof(payload) is distinct from 'object'
    or octet_length(payload::text)>512 then return '{"error":"invalid"}';end if;
  if not academy.consume('rewards115:'||actor,60,interval '1 minute') then return '{"error":"slow"}';end if;

  -- Other members can only see equipped rewards on a visible profile.
  if op='show' then
    select p.id,p.handle into subject,nickname from academy.players p join auth.users u on p.id='u:'||u.id::text
      where lower(p.handle)=lower(payload->>'handle') and u.email_confirmed_at is not null
      and u.deleted_at is null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until<=now());
    if subject is null or (actor<>subject and academy.blocked_pair(actor,subject)) then return '{"error":"unavailable"}'; end if;
    select * into r from academy.rewards115 where player=subject;
    return jsonb_build_object('handle',nickname,'title',coalesce(r.title,''),'frame',coalesce(r.frame,''));
  end if;

  if op='equip' and (category is null or category not in ('title','frame')
    or jsonb_typeof(payload->'id') is distinct from 'string') then return '{"error":"invalid"}';end if;
  insert into academy.rewards115(player) values(actor) on conflict do nothing;
  select * into strict r from academy.rewards115 where player=actor for update;
  if op='checkin' and (r.last_day is null or r.last_day<today) then
    checkin:=true;
    r.streak:=case when r.last_day=today-1 then r.streak+1 else 1 end;
    r.days:=r.days+1;
    r.best:=greatest(r.best,r.streak);
    r.last_day:=today;
    r.bonus:=r.bonus+5+case when r.streak%7=0 then 25 else 0 end;
  end if;

  select count(*),count(*) filter(where (w=actor and result='1-0') or (b=actor and result='0-1'))
    into games_count,wins_count from academy.games g
    where actor in (w,b) and w<>b and result in ('1-0','0-1','1/2-1/2') and cardinality(g.moves)>0;
  select coalesce(max(clean),0) into clean_count from academy.challenge_progress where player=actor;
  select coalesce(max(score),0) into rush_best from academy.rush_runs
    where player=actor and least(ended,deadline)<=now();
  select count(*) into shorts from academy_shorts.runs x where x.uid=auth.uid() and ms is not null;
  referrals:=coalesce(academy.referral_count115(actor),0);
  cups:=coalesce(academy.weekly_wins115(actor),0);

  with catalog(seq,id,kind,grp,name,label,val,goal) as (values
    (1,'arrival','title','login','First Light','Day signed in',r.best,1),
    (2,'dusk','frame','login','Violet dusk','Consecutive days',r.best,3),
    (3,'steadfast','title','login','Steadfast','Consecutive days',r.best,7),
    (4,'aurora','frame','login','Aurora','Consecutive days',r.best,14),
    (5,'sentinel','title','login','Dawn Sentinel','Consecutive days',r.best,30),
    (6,'solar','frame','login','Solar crown','Consecutive days',r.best,60),
    (7,'contender','title','play','Contender','Online games finished',games_count,1),
    (8,'frost','frame','play','Frost','Clean Daily solves',clean_count,5),
    (9,'finisher','title','play','Finisher','Online wins',wins_count,10),
    (10,'ember','frame','play','Ember','Best ranked Rush score',rush_best,10),
    (11,'shorts','title','play','Under Pressure','YouTube puzzles solved',shorts,15),
    (12,'obsidian','frame','play','Obsidian','Online games finished',games_count,50),
    (13,'veteran','title','play','Academy Veteran','Online wins',wins_count,100),
    (14,'scout','title','referral','Talent Scout','Qualified referrals',referrals,1),
    (15,'ambassador','title','referral','Ambassador','Qualified referrals',referrals,3),
    (16,'champion','title','weekly','Weekly Champion','Weekly Cups won',cups,1),
    (17,'laurel','frame','weekly','Golden laurel','Weekly Cups won',cups,3)
  ), achievements as (
    select *, val>=goal or id=any(r.earned) as unlocked from catalog
  )
  select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'group',grp,'name',name,'label',label,
           'value',val,'goal',goal,'unlocked',unlocked) order by seq),
         coalesce(array_agg(id order by seq) filter(where unlocked),'{}')
    into rewards,earned_now from achievements;

  if op='equip' then
    if selection<>'' and not exists(select from jsonb_array_elements(rewards) a
      where a->>'id'=selection and a->>'kind'=category and (a->>'unlocked')::boolean)
      then return '{"error":"locked"}';end if;
    if category='title' then r.title:=selection;else r.frame:=selection;end if;
  end if;
  if checkin or earned_now is distinct from r.earned or op='equip' then
    update academy.rewards115 set last_day=r.last_day,streak=r.streak,best=r.best,days=r.days,
      bonus=r.bonus,title=r.title,frame=r.frame,earned=earned_now where player=actor;
  end if;
  return jsonb_build_object('handle',nickname,'day',today,'streak',r.streak,'best',r.best,'days',r.days,
    'bonus',r.bonus,'todayXP',case when r.last_day=today then 5+case when r.streak%7=0 then 25 else 0 end else 0 end,
    'fresh',checkin,'title',r.title,'frame',r.frame,'items',rewards);
end $$;
revoke all on function academy.rewards_api115(text,jsonb) from public,anon;
grant execute on function academy.rewards_api115(text,jsonb) to authenticated;
create function public.academy_rewards115(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select academy.rewards_api115(op,payload) $$;
revoke all on function public.academy_rewards115(text,jsonb) from public,anon;
grant execute on function public.academy_rewards115(text,jsonb) to authenticated;
