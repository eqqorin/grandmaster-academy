import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
const migration = path=>db.exec(readFileSync('supabase/migrations/'+path+'.sql','utf8'));
const run = s=>db.exec(s);
const value = async (sql,args=[])=> (await db.query('select '+sql+' as value',args)).rows[0].value;
const id = 'abc00000-0000-4000-8000-000000000001';
try {
  await run(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to authenticated,anon;
    create table auth.users(id uuid primary key); insert into auth.users values('${id}');
    create function auth.uid() returns uuid language sql as $$ select '${id}'::uuid $$;
    create function auth.jwt() returns jsonb language sql as $$ select current_setting('test.jwt')::jsonb $$;`);
  await migration('20261231110000_public_reviews');
  const publish = `public.publish_review('1. e4 *','rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    '{"version":1,"side":"w","coach":"Academy Coach","points":[{"ply":0,"note":"Try e4","best":"e2e4"}]}','gma-engine')`;
  await run("set role anon");
  await assert.rejects(value(publish),/permission/);
  await run(`set role authenticated; set test.jwt='{"is_anonymous":true}'`);
  await assert.rejects(value(publish),/row-level security/);
  assert.equal(await value('reserve_review_coach()'),false);
  await run(`set test.jwt='{"is_anonymous":false}'`);
  const slug = await value(publish);
  assert.match(slug,/^[A-Za-z0-9_-]{22}$/);
  await assert.rejects(run('select * from public_reviews'),/permission/);
  await assert.rejects(run('delete from public_reviews'),/permission/);
  for (let i=0;i<11;i++) assert.equal(await value('reserve_review_coach()'),i<10);
  await run('set role service_role'); assert.notEqual(await value(publish),slug);
  await run('set role anon');
  assert.equal((await value('get_public_review($1)',[slug])).summary_json.points[0].note,'Try e4');
  assert.equal(await value('get_public_review($1)',['%']),null);
  await assert.rejects(run('select * from public_reviews'),/permission/);
  await run('reset role');
  console.log('PASS review RLS, quota, member and service publication, anonymous exact-slug lookup');
} finally {await db.close()}
