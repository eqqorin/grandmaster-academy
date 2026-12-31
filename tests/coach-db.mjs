// Run using the repository's Quick Play PGlite dev installation.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {PGlite}=createRequire(new URL('../tools/quick-play/package.json',import.meta.url))('@electric-sql/pglite');
const db=new PGlite();
const a=crypto.randomUUID(), b=crypto.randomUUID(), id=crypto.randomUUID();
try {
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema academy;
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function public.academy_membership() returns jsonb language sql as $$select '{"handle":"Student"}'::jsonb$$;
    create function academy.consume(text,integer,interval) returns boolean language sql as $$select true$$;
    create table academy.games(id uuid primary key,w text not null,b text,reserved text,kind text not null
      constraint games_kind_check check(kind in ('queue','friend','rematch')), rated boolean not null default false,
      seconds int not null, inc int not null,moves text[] not null default '{}',white_ms bigint not null, black_ms bigint not null,
      stamp timestamptz default now(), result text, reason text,delta int default 0,check (w<>b));
    alter table academy.games enable row level security;
    create policy closed on academy.games using(false) with check(false);
    grant usage on schema academy to authenticated;
    grant select on academy.games to authenticated;
    insert into academy.games(id,w,kind,seconds,inc,white_ms,black_ms) values(gen_random_uuid(),'u:old','queue',600,0,0,0);`);
  const policy=async()=> (await db.query("select relrowsecurity,qual,with_check from pg_class join pg_policies on tablename=relname where relname='games'")).rows;
  const before=await policy();
  await db.exec(await readFile(new URL('../supabase/migrations/20261231120000_coach_games.sql',import.meta.url),'utf8'));
  assert.deepEqual(await policy(),before);
  await db.exec(`set role authenticated; set request.jwt.claim.sub='${a}'`);
  const save=(player=a,elo=0,game=id,move='e2e4',bot='crownforge',side='w')=>
    db.query("select public.academy_save_coach_game($1,$2,$3,$4,$5,'0-1',array[$6::text],'checkmate')",[player,game,bot,elo,side,move]);
  const get=async(player=a)=>(await db.query("select public.academy_coach_record($1,'crownforge') r",[player])).rows[0].r;
  await save();await save();
  assert.equal((await get()).losses,1);
  assert.equal((await db.query('select * from academy.games')).rows.length,0);
  await assert.rejects(save(b));await assert.rejects(get(b));
  await assert.rejects(save(a,1201));
  for(const [bot,elo] of [['boss',1600],['unknown',2000],['crownforge',599],['crownforge',2501],['crownforge',null]])
    await assert.rejects(save(a,elo,crypto.randomUUID(),'e2e4',bot));
  await assert.rejects(save(a,0,crypto.randomUUID(),'bad'));
  await save(a,0,crypto.randomUUID(),'e2e4','crownforge','b');
  await assert.rejects(save(a,2900,crypto.randomUUID(),'e2e4','boss'));
  assert.equal((await get()).wins,1);
  assert.deepEqual((await get()).recent.map(g=>g.elo),[0,0]);
  await db.exec(`set request.jwt.claim.sub='${b}'`);
  assert.equal((await get(b)).recent.length,0);
  await db.exec('reset role; set role anon');
  await assert.rejects(get(b));
  await db.exec('reset role');
  assert.equal((await db.query("select count(*)::int n from academy.games where rated or delta<>0")).rows[0].n,0);
  assert.equal((await db.query("select count(*)::int n from academy.games where kind='queue' and bot_persona is null")).rows[0].n,1);
  console.log('Coach migration, existing RLS, identity, retries, W/D/L, invalid records, isolation and rating neutrality passed');
} finally {await db.close();}
