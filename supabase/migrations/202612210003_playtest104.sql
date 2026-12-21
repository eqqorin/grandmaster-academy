-- Apply atomically before advertising paid participation. Never silently
-- convert an existing free application to a paid test, or reopen a used seat.
lock table academy_beta.cohort in share row exclusive mode;
do $$
begin
  if exists(select from academy_beta.cohort where accepted <> 0)
     or exists(select from academy_beta.applications where status in ('pending','accepted')) then
    raise exception 'Resolve existing applications before enabling a paid cohort';
  end if;
end $$;

create table academy_beta.rewards (
  application_id uuid primary key references academy_beta.applications(id) on delete cascade,
  consent_at timestamptz not null default clock_timestamp(),
  stage text not null default 'active' check(stage in ('active','review','ready','sending','paid')),
  reviewed_game uuid,
  puzzles text[] not null default '{}' check(cardinality(puzzles)<=5),
  feedback text check(char_length(feedback) between 10 and 1000),
  title text check(title in ('First Knight','Royal Scout')),
  destination text,
  submitted_at timestamptz,
  approved_at timestamptz, approved_by uuid,
  started_at timestamptz, started_by uuid,
  check (stage='active' or (reviewed_game is not null and cardinality(puzzles)=5
     and feedback is not null and title is not null and destination is not null and submitted_at is not null)),
  check ((stage in ('ready','sending','paid'))=(approved_at is not null and approved_by is not null)),
  check ((stage in ('sending','paid'))=(started_at is not null and started_by is not null))
);
create unique index one_beta_destination on academy_beta.rewards(lower(destination)) where destination is not null;
-- Start a minimal ledger entry before PayPal is used. Account deletion
-- removes the raw address, feedback and profile but keeps the record and
-- an address fingerprint for duplicate prevention within this one cohort.
create table academy_beta.payments (
  application_id uuid primary key,
  recipient_key bytea not null unique,
  started_at timestamptz not null default clock_timestamp(),
  reference text unique check(reference ~ '^[A-Z0-9]{8,32}$'),
  amount_cents integer not null default 500 check(amount_cents=500),
  recorded_by uuid,
  recorded_at timestamptz,
  check ((reference is null)=(recorded_by is null) and (reference is null)=(recorded_at is null))
);
alter table academy_beta.rewards enable row level security;
alter table academy_beta.payments enable row level security;
revoke all on academy_beta.rewards, academy_beta.payments from public, anon, authenticated;

-- Preserve the session checks, serialized capacity guard and queue logic.
alter function academy_beta.manage(text,jsonb) rename to manage100;
revoke all on function academy_beta.manage100(text,jsonb) from public, anon, authenticated;

create function academy_beta.eligible_game(g academy.games,actor text,since_time timestamptz)
returns boolean language sql immutable set search_path='' as $$
  select actor in ((g).w,(g).b) and (g).w<>(g).b and (g).rated is false
    and (g).result in ('1-0','0-1','1/2-1/2') and cardinality((g).moves)>0
    and (g).stamp>=since_time
$$;
revoke all on function academy_beta.eligible_game(academy.games,text,timestamptz) from public,anon,authenticated;

create function academy_beta.detail104(target uuid,manager boolean) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('stage',r.stage,'puzzles',cardinality(r.puzzles),
    'game',r.reviewed_game is not null or exists(
      select from academy.games g where ('u:'||a.applicant::text) in (g.w,g.b)
        and g.stamp>=a.decided_at and academy_beta.eligible_game(g,'u:'||a.applicant::text,a.decided_at)),
    'review',r.reviewed_game is not null,'feedback',r.feedback,'title',r.title,
    'email',case when manager and r.stage='sending' then r.destination
                 when not manager and r.stage='active' then u.email end,
    'reference',case when manager and r.stage='paid' then p.reference end)
  from academy_beta.applications a join academy_beta.rewards r on r.application_id=a.id
    join auth.users u on u.id=a.applicant
    left join academy_beta.payments p on p.application_id=a.id
  where a.id=target and a.status='accepted'
$$;
revoke all on function academy_beta.detail104(uuid,boolean) from public, anon, authenticated;

create function academy_beta.manage(op text,payload jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  actor text:='u:'||uid::text;
  manager boolean;
  result jsonb;
  a academy_beta.applications;
  r academy_beta.rewards;
  addr text;
  note text;
  ref text;
  game_id uuid;
  challenge jsonb;
begin
  if op is null or jsonb_typeof(payload) is distinct from 'object'
    or op not in ('mine','admin','apply','accept','decline','pause','open','review','challenge',
                  'feedback','approve_reward','begin_payout','record_paid','title') then
    raise exception 'Invalid operation';
  end if;
  manager:=op in ('admin','accept','decline','pause','open','approve_reward','begin_payout','record_paid');
  -- Every route, including reads of profile titles, checks the current verified
  -- session. Admin operations additionally require dashboard membership.
  if op in ('mine','admin','accept','decline','pause','open','apply') then
    if op='apply' and (payload->'consent') is distinct from '"yes"'::jsonb then
      raise exception 'Confirm eligibility and PayPal availability';
    end if;
    result:=academy_beta.manage100(op,payload);
    if op in ('mine','apply') and exists(
      select from academy_beta.payments p join auth.users u
        on p.recipient_key=sha256(convert_to(lower(u.email),'UTF8')) where u.id=uid
    ) then
      if op='apply' then raise exception 'Already participated'; end if;
      result:=result||'{"eligible":false}'::jsonb;
    end if;
    if op='apply' then
      insert into academy_beta.rewards(application_id)
        select id from academy_beta.applications where applicant=uid;
    elsif op='accept' and not exists(select from academy_beta.rewards where application_id=(payload->>'id')::uuid) then
      raise exception 'Missing consent';
    end if;
  elsif manager then
    perform academy_beta.manage100('admin','{}');
    select * into a from academy_beta.applications
      where id=(payload->>'id')::uuid and status='accepted' and applicant<>uid for update;
    if found then
      select * into strict r from academy_beta.rewards where application_id=a.id for update;
    elsif op<>'record_paid' or exists(select from academy_beta.applications where id=(payload->>'id')::uuid) then
      raise exception 'Missing approved application';
    end if;
    if op='approve_reward' and r.stage='review' then
      update academy_beta.rewards set stage='ready',approved_at=clock_timestamp(),approved_by=uid
        where application_id=a.id;
    elsif op='begin_payout' and r.stage='ready' then
      -- Reveal only the exact address verified and confirmed at submission.
      -- A changed address needs resolution before any manual transfer.
      if not exists(select from auth.users where id=a.applicant and email=r.destination
          and email_confirmed_at is not null and deleted_at is null) then
        raise exception 'Recheck the verified destination';
      end if;
      insert into academy_beta.payments(application_id,recipient_key)
        values(a.id,sha256(convert_to(lower(r.destination),'UTF8')));
      update academy_beta.rewards set stage='sending',started_at=clock_timestamp(),started_by=uid
        where application_id=a.id;
    elsif op='record_paid' and (r.stage='sending' or a.id is null) and payload->'confirm'='true'::jsonb
          and jsonb_typeof(payload->'reference')='string' then
      ref:=upper(btrim(payload->>'reference'));
      update academy_beta.payments set reference=ref,recorded_by=uid,recorded_at=clock_timestamp()
        where application_id=(payload->>'id')::uuid and reference is null;
      if not found then raise exception 'No open payment record'; end if;
      update academy_beta.rewards set stage='paid' where application_id=a.id;
    else raise exception 'Recheck the current payout status and receipt';
    end if;
    result:=academy_beta.manage100('admin','{}');
  else
    result:=academy_beta.manage100('mine','{}');
    if op='title' then
      -- Only a paid cosmetic is public. Never reveal player eligibility,
      -- feedback, payment status or contact details through a profile.
      return jsonb_build_object('title',(
        select t.title from academy.players p
          join academy_beta.applications x on p.id='u:'||x.applicant::text
          join academy_beta.rewards t on t.application_id=x.id
        where x.status='accepted' and t.stage='paid' and
          (case when payload->>'handle' is null then p.id=actor else p.handle=payload->>'handle' end)
        limit 1));
    end if;
    select * into a from academy_beta.applications where applicant=uid and status='accepted' for update;
    if not found then
      if op='review' then return '{}'::jsonb; end if;
      raise exception 'Approved tester required';
    end if;
    select * into strict r from academy_beta.rewards where application_id=a.id for update;
    if op='review' then
      if r.stage='active' and r.reviewed_game is null then
        select g.id into game_id from academy.games g where g.id=(payload->>'id')::uuid
          and academy_beta.eligible_game(g,actor,a.decided_at);
        if found then update academy_beta.rewards set reviewed_game=game_id where application_id=a.id; end if;
      end if;
      return '{}'::jsonb;
    end if;
    if r.stage<>'active' then raise exception 'Feedback already submitted'; end if;
    if op='challenge' then
      challenge:=public.academy_challenge(payload->>'action',(payload->>'run_id')::uuid,
        (payload->>'revision')::integer,payload->>'move_uci');
      if payload->>'action'='move' and (payload->>'move_uci') ~ '^[a-h][1-8][a-h][1-8][qrbn]?$'
        and challenge->>'verdict' in ('solved','continue','miss') and challenge->>'id' is not null
        and cardinality(r.puzzles)<5 and not ((challenge->>'id')=any(r.puzzles)) then
        update academy_beta.rewards set puzzles=array_append(puzzles,challenge->>'id')
          where application_id=a.id returning * into r;
      end if;
      return challenge || jsonb_build_object('playtestCount',cardinality(r.puzzles));
    end if;
    select email into strict addr from auth.users where id=uid;
    note:=regexp_replace(payload->>'feedback','^[[:space:]]+|[[:space:]]+$','','g');
    if r.reviewed_game is null or cardinality(r.puzzles)<>5 or
       jsonb_typeof(payload->'feedback') is distinct from 'string' or char_length(note) not between 10 and 1000
       or payload->'confirm' is distinct from 'true'::jsonb or addr is null or addr=''
       or payload->>'email' is distinct from addr or coalesce(payload->>'title','') not in ('First Knight','Royal Scout') then
      raise exception 'Check tasks, feedback, title and payment confirmation';
    end if;
    update academy_beta.rewards set stage='review',feedback=note,title=payload->>'title',
      destination=addr,submitted_at=clock_timestamp() where application_id=a.id;
  end if;
  if manager then
    result:=result || jsonb_build_object('entries',(
      select coalesce(jsonb_agg(case when e->>'status'='accepted'
        then e||jsonb_build_object('test',academy_beta.detail104((e->>'id')::uuid,true))
        else e end order by n),'[]'::jsonb)
      from jsonb_array_elements(result->'entries') with ordinality as t(e,n)));
    -- Reconcile a transfer already in flight even if the user deleted their
    -- account. Do not recreate the user, their contact details or feedback.
    result:=result||jsonb_build_object('entries',(result->'entries')||(
      select coalesce(jsonb_agg(jsonb_build_object(
        'status','accepted','handle','Closed account','id',p.application_id,
        'submitted',p.started_at,'test',jsonb_build_object('closedAccount',true,
          'stage',case when p.reference is null then 'sending' else 'paid' end,
          'reference',p.reference)) order by p.started_at),'[]'::jsonb)
      from academy_beta.payments p where not exists(
        select from academy_beta.applications x where x.id=p.application_id)));
    result:=result||jsonb_build_object('paidCount',(select count(reference) from academy_beta.payments));
  elsif result->>'status'='accepted' then
    result:=result || jsonb_build_object('test',academy_beta.detail104(
      (select id from academy_beta.applications where applicant=uid),false));
  end if;
  return result||'{"paidTest":true}'::jsonb;
end $$;
revoke all on function academy_beta.manage(text,jsonb) from public,anon,authenticated;
grant execute on function academy_beta.manage(text,jsonb) to authenticated;
create or replace function public.academy_beta100(op text,payload jsonb default '{}'::jsonb)
returns jsonb language sql volatile security invoker set search_path='' as $$
  select academy_beta.manage(op,payload)
$$;
