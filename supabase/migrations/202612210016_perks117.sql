-- Daily free rewards share the existing per-player lock and bonus balance.
-- No new public RPCs or direct table privileges. Keep the original achievements,
-- equipped selections and already accrued sign-in XP intact.
alter table academy.rewards115
  add column chest_day date,
  add column chest_count integer not null default 0 check(chest_count>=0),
  add column chest_xp integer not null default 0 check(chest_xp in (0,5,10,15,25,50)),
  add column chest_prize text not null default '' check(chest_prize in ('','jade','nebula','starlit','oracle'));

create or replace function academy.rewards_api115(op text, payload jsonb) returns jsonb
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
  opened boolean:=false;
  prize text;
  roll double precision;
  study jsonb; training_xp bigint:=0; career_level bigint;
  yt_current integer; yt_best integer; yt_today text;
begin
  if uid is null then raise exception 'Sign in required';end if;
  select p.handle into nickname from academy.players p join auth.users u on p.id='u:'||u.id::text
    where p.id=actor and u.email_confirmed_at is not null and u.deleted_at is null
    and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now());
  if nickname is null then return '{"error":"unavailable"}';end if;
  if op is null or op not in ('checkin','equip','show','chest') or jsonb_typeof(payload) is distinct from 'object'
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

  if op='chest' then
    -- Reject stale screens across midnight. No player/XP/prize input is accepted.
    if payload<>jsonb_build_object('day',today) or r.last_day is distinct from today
      then return '{"error":"refresh"}'; end if;
    if r.chest_day is null or r.chest_day<today then
      opened:=true;
      r.chest_day:=today;
      r.chest_count:=r.chest_count+1;
      roll:=random();
      r.chest_xp:=case when roll<0.35 then 5 when roll<0.70 then 10
        when roll<0.90 then 15 when roll<0.98 then 25 else 50 end;
      r.bonus:=r.bonus+r.chest_xp;
      -- One new cosmetic at most. The two titles are less common than frames.
      -- Every seventh opening guarantees an unowned item while any remain.
      roll:=random();
      select item into prize from (values
        ('jade',false),('nebula',false),('starlit',true),('oracle',true)
      ) as pool(item,rare)
      where not (item=any(r.earned))
        and (r.chest_count%7=0 or case when rare then roll<0.05 else roll>=0.05 and roll<0.20 end)
      order by random() limit 1;
      r.chest_prize:=coalesce(prize,'');
      if prize is not null then r.earned:=array_append(r.earned,prize); end if;
    end if;
  end if;

  -- Match academy.js using this player's synced training record only. Training
  -- is personal/importable progress. It does not award rated or competitive credit.
  select p.payload->'gm-study' into study from public.academy_progress p where p.owner=auth.uid();
  if jsonb_typeof(study->'wins')='object' then
    select count(*)*10 into training_xp from jsonb_object_keys(study->'wins');
  end if;
  if jsonb_typeof(study->'bonus')='number' and (study->>'bonus')~'^[0-9]{1,9}$' then
    training_xp:=training_xp+(study->>'bonus')::bigint;
  end if;
  career_level:=1+(training_xp+r.bonus)/100;

  -- One solved challenge advances one published Pacific day. Empty calendar
  -- days are neutral. A missed day only breaks the run once that day closes.
  with published as (
    select distinct p.day from academy_shorts.posts p where p.day<=today
  ), results as (
    select p.day,exists(select from academy_shorts.runs s where s.uid=auth.uid()
      and s.day=p.day and not s.failed and s.ms between 1 and 30000) solved
    from published p
  ), spans as (
    select day,solved,count(*) filter(where not solved) over(order by day) as series
    from results where day<today or solved
  ), lengths as (
    select series,max(day) as last_date,count(*) filter(where solved)::int as n
    from spans group by series
  )
  select coalesce((select n from lengths order by last_date desc limit 1),0),
    coalesce((select max(n) from lengths),0),
    coalesce((select case when solved then 'solved' else 'open' end from results where day=today),'none')
    into yt_current,yt_best,yt_today;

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
    (17,'laurel','frame','weekly','Golden laurel','Weekly Cups won',cups,3),
    (18,'jade','frame','chest','Jade mosaic','Mystery chest',0,1),
    (19,'nebula','frame','chest','Nebula','Mystery chest',0,1),
    (20,'starlit','title','chest','Star Collector','Rare chest reward',0,1),
    (21,'oracle','title','chest','Royal Oracle','Rare chest reward',0,1),
    (22,'premiere','title','youtube','Premiere Player','YouTube streak in days',yt_best,3),
    (23,'scarlet','frame','youtube','Scarlet star','YouTube streak in days',yt_best,7),
    (24,'headliner','title','youtube','Headliner','YouTube streak in days',yt_best,30),
    (25,'bronze117','frame','prestige','Bronze','Training level',career_level,5),
    (26,'silver117','frame','prestige','Silver','Training level',career_level,10),
    (27,'gold117','frame','prestige','Gold','Training level',career_level,25),
    (28,'platinum117','frame','prestige','Platinum','Training level',career_level,50),
    (29,'diamond117','frame','prestige','Diamond','Training level',career_level,100)
  ), achievements as (
    select *, val>=goal or id=any(r.earned) as unlocked from catalog
  )
  select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'group',grp,'name',name,'label',label,
           'value',case when grp='chest' and unlocked then 1 else val end,'goal',goal,'unlocked',unlocked) order by seq),
         coalesce(array_agg(id order by seq) filter(where unlocked),'{}')
    into rewards,earned_now from achievements;

  if op='equip' then
    if selection<>'' and not exists(select from jsonb_array_elements(rewards) a
      where a->>'id'=selection and a->>'kind'=category and (a->>'unlocked')::boolean)
      then return '{"error":"locked"}';end if;
    if category='title' then r.title:=selection;else r.frame:=selection;end if;
  end if;
  if checkin or opened or earned_now is distinct from r.earned or op='equip' then
    update academy.rewards115 set last_day=r.last_day,streak=r.streak,best=r.best,days=r.days,
      chest_day=r.chest_day,chest_count=r.chest_count,chest_xp=r.chest_xp,chest_prize=r.chest_prize,
      bonus=r.bonus,title=r.title,frame=r.frame,earned=earned_now where player=actor;
  end if;
  return jsonb_build_object('handle',nickname,'day',today,'streak',r.streak,'best',r.best,'days',r.days,
    'bonus',r.bonus,'todayXP',case when r.last_day=today then 5+case when r.streak%7=0 then 25 else 0 end else 0 end,
    'chest',jsonb_build_object('opened',coalesce(r.chest_day=today,false),'count',r.chest_count,
      'xp',case when r.chest_day=today then r.chest_xp else 0 end,
      'prize',case when r.chest_day=today then r.chest_prize else '' end),
    'youtube',jsonb_build_object('current',yt_current,'best',yt_best,'today',yt_today),
    'level',career_level,'fresh',checkin,'title',r.title,'frame',r.frame,'items',rewards);
end $$;
revoke all on function academy.rewards_api115(text,jsonb) from public,anon;
grant execute on function academy.rewards_api115(text,jsonb) to authenticated;
