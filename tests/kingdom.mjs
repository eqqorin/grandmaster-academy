import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite();
await db.exec(
  `create role anon;create role authenticated;create role service_role; create schema academy;create table academy.players(id text primary key,handle text,rating integer default 200);create table academy.games(id serial primary key,w text,b text,stamp timestamptz default now(),rated bool default true,kind text default 'queue',moves text[] default array_fill('x'::text,array[12]), result text,reason text,white_ms int default 1000,black_ms int default 1000);`,
);
for (const file of ["004_guest_limits", "006_kingdom"])
  await db.exec(
    readFileSync("supabase/migrations/202610010" + file + ".sql", "utf8"),
  );
const a = "u:" + "1".repeat(36),
  b = "u:" + "2".repeat(36);
const call = async (who = a, device = "a", p = "pulse") =>
  (
    await db.query("select public.kingdom_state($1,$2,$3) x", [
      who,
      device.repeat(64),
      p,
    ])
  ).rows[0].x;
await db.query(
  "insert into academy.players(id,handle) values($1,'Alpha'),($2,'Beta')",
  [a, b],
);
await db.exec("set role anon");
await assert.rejects(call(), /permission denied/);
await db.exec("set role authenticated");
await assert.rejects(call(), /permission denied/);
await db.exec("set role service_role");
assert.equal((await call()).members, 1);
assert.equal((await call(a, "b")).online, 1);
assert.equal((await call("g:" + "e".repeat(64), "c")).online, 2);
await db.exec(
  "reset role; update academy.presence set seen=now()-interval '91 seconds'",
);
assert.equal((await call()).online, 1);
await db.query(
  "insert into academy.games(w,b,result) select $1,$2,'1-0' from generate_series(1,6)",
  [a, b],
);
await db.query(
  "insert into academy.games(w,b,result,stamp) values ($1,$2,'0-1',date_trunc('month',now())-interval '1 day')",
  [a, b],
);
await db.query(
  "insert into academy.games(w,b,result,moves) values ($1,$2,'1-0','{}'),($1,$2,null,'{}')",
  [a, b],
);
assert.equal((await call()).completed, 8);
const s = await call(a, "a", "season");
assert.equal(s.leaders[0].points, 9);
assert(s.leaders[0].mine);
assert(!JSON.stringify(s).includes(a));
for (const p of ["day", "week", "all", "season"])
  assert.equal((await call(b, "c", p)).awards.length, 1);
assert.equal(
  (await db.query("select count(*)::int n from academy.laurels")).rows[0].n,
  1,
);
await db.exec("update academy.guest_limits set hits=15");
await assert.rejects(call(), /Please wait/);
console.log(
  "PASS private access, deduplication, expiry, aggregate counts, rank, anti-farm, permanent awards, limits",
);
await db.close();
