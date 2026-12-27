-- Disposable local database only. Run once in an empty instance created by run-local.sh.
-- Only the member progress and puzzle / pull paths are implemented here.
\set ON_ERROR_STOP 1
BEGIN;
CREATE ROLE authenticated NOLOGIN NOINHERIT;
CREATE SCHEMA auth;
CREATE SCHEMA academy;
CREATE SCHEMA gm;
CREATE SCHEMA gma_access;
CREATE TABLE auth.users(
  id uuid PRIMARY KEY, email_confirmed_at timestamptz, deleted_at timestamptz, is_anonymous boolean, banned_until timestamptz
);
CREATE TABLE auth.sessions(
  id uuid PRIMARY KEY, user_id uuid REFERENCES auth.users, not_after timestamptz, created_at timestamptz DEFAULT now()
);
CREATE INDEX sessions_user_id_idx ON auth.sessions(user_id);
CREATE INDEX user_id_created_at_idx ON auth.sessions(user_id,created_at);
CREATE TABLE academy.dashboard_admins(user_id uuid PRIMARY KEY);
CREATE TABLE gma_access.links(id uuid PRIMARY KEY,adult uuid,kind text,pupil uuid,adult_ok boolean,pupil_ok boolean,UNIQUE(adult,kind,pupil));
CREATE INDEX links_pupil ON gma_access.links(pupil);
CREATE TABLE public.coach_signal255(coach uuid PRIMARY KEY,revision uuid DEFAULT gen_random_uuid());
CREATE OR REPLACE FUNCTION auth.uid()
 RETURNS uuid
 LANGUAGE sql
 STABLE
AS $function$
  select 
  coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$function$;
CREATE OR REPLACE FUNCTION auth.jwt()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
  select 
    coalesce(
        nullif(current_setting('request.jwt.claim', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')
    )::jsonb
$function$;
CREATE OR REPLACE FUNCTION gma_access.valid_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
 and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false)
 and (u.banned_until is null or u.banned_until<=now()))
$function$;
CREATE VIEW gma_access.staff AS  SELECT user_id
   FROM academy.dashboard_admins
  WHERE user_id = auth.uid() AND (auth.jwt() ->> 'aal'::text) = 'aal2'::text AND gma_access.valid_user();
CREATE OR REPLACE FUNCTION gma_access.record_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists(select 1 from gma_access.staff where user_id=auth.uid())
$function$;

CREATE TABLE public.academy_progress(
 owner uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
 revision bigint NOT NULL DEFAULT 1 CHECK (revision>0),
 payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object' AND octet_length(payload::text)<=1000000),
 modified timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE gm.activity246(
 owner uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 seq bigint GENERATED ALWAYS AS IDENTITY, kind text NOT NULL CHECK(kind IN ('game','puzzle','attempt','solve','review','plan','drill','library')),
 event_key text NOT NULL, body jsonb NOT NULL CHECK(jsonb_typeof(body)='object' AND octet_length(body::text)<=196608),
 received timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(owner,seq), UNIQUE(owner,kind,event_key)
);
CREATE INDEX activity246_mode ON gm.activity246(owner,kind,seq DESC);
ALTER TABLE gm.activity246 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_progress ENABLE ROW LEVEL SECURITY;
CREATE POLICY permanent_member294 ON public.academy_progress AS RESTRICTIVE FOR ALL TO authenticated
 USING ((SELECT gma_access.valid_user()));
CREATE POLICY record_visibility ON public.academy_progress FOR SELECT TO authenticated
 USING (((owner = (SELECT auth.uid())) AND (SELECT gma_access.valid_user())) OR (SELECT gma_access.record_admin()));
CREATE OR REPLACE FUNCTION gma_access.signal255()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;
CREATE TRIGGER coach255 AFTER INSERT OR UPDATE ON gm.activity246 FOR EACH ROW WHEN ((new.kind = ANY (ARRAY['attempt'::text, 'review'::text, 'puzzle'::text]))) EXECUTE FUNCTION gma_access.signal255();
CREATE OR REPLACE FUNCTION public.academy_sync246(op text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 me uuid:=auth.uid(); payload jsonb:=args->'data'; k text:=args->>'key';
 n bigint; batch jsonb; previous jsonb;
begin
 if me is null or not coalesce(gma_access.valid_user(),false) or
  (args->>'owner')::uuid is distinct from me then raise exception 'Account changed';end if;
 if op='pull' then
  select coalesce(jsonb_agg(x order by x.seq),'[]') into batch from
  (select seq,kind,body from gm.activity246 where owner=me and seq>coalesce((args->>'after')::bigint,0)
   and kind in ('game','puzzle','plan','drill','library') order by seq limit 16) x;
  return jsonb_build_object('rows',batch);
 elsif op='recent' then
  return jsonb_build_object('puzzles',(select count(*) from gm.activity246 where owner=me and kind='puzzle'),
    'recent',(select jsonb_agg(t order by seq desc) from (select seq,kind,received,
      case when kind='puzzle' then body->>'title' else body->>'slug' end title,
      case when kind='puzzle' then body->>'solved' else a.solved::text end solved
      from gm.activity246 e left join gm.attempts a on a.user_id=me and a.id=case when e.kind='attempt' then e.event_key::uuid end and e.kind='attempt'
      where owner=me and kind in ('puzzle','attempt') order by seq desc limit 12)t));
 end if;
 if k is null or length(k) not between 1 and 120 or jsonb_typeof(payload) is distinct from 'object'
 then raise exception 'Malformed event';end if;
 if op='game' then
  if coalesce(payload->>'type','') not in ('practice','import') or coalesce(length(payload->>'pgn'),0)=0
   or jsonb_typeof(payload->'stamp') is distinct from 'number' then raise exception 'Invalid game';end if;
  k:=md5(jsonb_build_array(payload->>'type',payload->>'pgn',payload->>'side',
      case when payload->>'type'='practice' then payload->>'stamp' end)::text);
 elsif op='puzzle' then
  if jsonb_typeof(payload->'solved') is distinct from 'boolean' or jsonb_typeof(payload->'moves') is distinct from 'array'
    or jsonb_typeof(payload->'fen') is distinct from 'string' then raise exception 'Invalid puzzle';end if;
  if k like 'legacy:%' then k:='legacy:'||md5(payload::text);end if;
 elsif op='review' then
  k:=md5(jsonb_build_array(payload->>'side',payload->>'pgn',payload->>'summary')::text);
 elsif op in ('plan','drill','library') then
  k:=md5(payload::text);
 elsif op='attempt' then
  if (payload->>'id')::uuid is distinct from k::uuid then raise exception 'Invalid attempt';end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,246));
 insert into gm.activity246(owner,kind,event_key,body) values(me,op,k,payload)
 on conflict(owner,kind,event_key) do nothing returning seq into n;
 if n is null then
  select body into previous from gm.activity246 where owner=me and kind=op and event_key=k;
  if previous is distinct from payload and op not in ('game','review') then raise exception 'Conflicting event';end if;
  return jsonb_build_object('ack',args->>'key');
 end if;
 if op in ('attempt','review') then
  perform public.academy_records245(op,payload);
 elsif op='solve' then
  perform public.academy_learning244('solve',payload);
  perform gm.refresh245(me);
 end if;
 return jsonb_build_object('ack',args->>'key');
end $function$;
REVOKE ALL ON FUNCTION public.academy_sync246(text,jsonb) FROM PUBLIC;
GRANT USAGE ON SCHEMA public,auth,gma_access TO authenticated;
GRANT SELECT ON public.academy_progress TO authenticated;
GRANT EXECUTE ON FUNCTION public.academy_sync246(text,jsonb) TO authenticated;
-- 50k synthetic progress rows to make a sequential scan distinguishable. The first 1,000 are available to test.
INSERT INTO auth.users(id,email_confirmed_at,is_anonymous)
SELECT ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,now(),false FROM generate_series(1,50000) AS i;
INSERT INTO auth.sessions(id,user_id)
SELECT ('10000000-0000-4000-8000-'||right(id::text,12))::uuid,id FROM auth.users;
INSERT INTO public.academy_progress(owner,payload) SELECT id,jsonb_build_object('fixture',true,'lesson',1) FROM auth.users;
COMMIT;
ANALYZE;

