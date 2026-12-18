import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite();
await db.exec(`create role authenticated;create role anon;create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('iat',extract(epoch from now())::bigint) $$;
grant usage on schema auth to authenticated;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');`);
await db.exec(readFileSync("schema.sql", "utf8"));
const user = async (n) =>
  db.exec(
    "set role authenticated; set test.uid='00000000-0000-0000-0000-00000000000" +
      n +
      "'",
  );
const save = (n) => db.query("select save_academy(" + n + ",'{}')");
const read = async () =>
  (await db.query("select revision from academy_progress")).rows;
await db.exec("set role anon");
await assert.rejects(save(0), /permission denied/);
await assert.rejects(read(), /permission denied/);
await user(1);
await save(0);
await save(1);
await assert.rejects(save(1), /Revision conflict/);
await assert.rejects(save(0), /Revision conflict/);
await assert.rejects(
  db.query("update academy_progress set revision=5"),
  /permission denied/,
);
await user(2);
assert.equal((await read()).length, 0);
await save(0);
await db.query("select delete_academy_account()");
assert.equal((await read()).length, 0);
await user(1);
assert.equal(Number((await read())[0].revision), 2);
await db.close();
console.log("Policy checks passed");
