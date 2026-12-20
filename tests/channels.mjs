import {PGlite} from "@electric-sql/pglite";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const db = new PGlite();
await db.exec(`create schema academy;create schema auth;
  create role anon;create role authenticated;
  grant usage on schema academy to authenticated;
  create table auth.users (id uuid primary key, email_confirmed_at timestamptz);
  create table academy.dashboard_admins(user_id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  insert into auth.users values ('00000000-0000-0000-0000-000000000001',now()),
    ('00000000-0000-0000-0000-000000000002',now()),('00000000-0000-0000-0000-000000000003',null);
  insert into academy.dashboard_admins select id from auth.users where id::text not like '%2'`);
await db.exec(readFileSync("supabase/migrations/20261220104539_featured_chess_channels.sql","utf8"));
const count = async()=> (await db.query("select count(*) n from public.academy_channels")).rows[0].n;
const add = "insert into public.academy_channels values(8,'youtube','abcde123456','Demo')";
for (const who of [0,2,3,1]) {
  await db.exec("reset role; set role "+(who?"authenticated":"anon")+";set test.uid='00000000-0000-0000-0000-00000000000"+who+"'");
  assert.equal(await count(),7);
  await assert.rejects(db.exec("update public.academy_channels set label='Edited'"));
  if (who!==1) {
    await assert.rejects(db.exec(add));
    if (who) await db.exec('delete from public.academy_channels');
    else await assert.rejects(db.exec('delete from public.academy_channels'));
    assert.equal(await count(),7);
  } else {
    for(const [platform,id] of [['youtube','<script>'],['twitch','any/host'],['kick','foo?muted=1'],['x','https://example.org']])
      await assert.rejects(db.query("insert into public.academy_channels values(8,$1,$2,'Test')",[platform,id]));
    await db.exec(add);
    assert.equal(await count(),8);
    await db.exec("delete from public.academy_channels where slot=8");
    assert.equal(await count(),7);
  }
}
console.log("PASS public channel reads, denied guest, regular and unverified admin writes, verified admin curation, platform and ID validation");
await db.close();
