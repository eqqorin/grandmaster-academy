import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite();
await db.exec(
  `create role anon;create role authenticated;create role service_role; create schema academy;create table academy.players(id text primary key,handle text,created_at timestamptz default now(),rating integer default 200);create table academy.games(id serial primary key,w text,b text,stamp timestamptz default now(),rated bool default true,kind text default 'queue',moves text[] default array_fill('x'::text,array[12]), result text,reason text,seconds int default 300,white_ms int default 1000,black_ms int default 1000);`,
);
for (const file of ["004_guest_limits", "006_kingdom", "007_realms"])
  await db.exec(
    readFileSync("supabase/migrations/202610010" + file + ".sql", "utf8"),
  );
const a = "u:" + "1".repeat(36),
  b = "u:" + "2".repeat(36);
const report = async (id, pledge = null, name = null) =>
  (await db.query("select public.realm_report($1,$2,$3) r", [id, pledge, name]))
    .rows[0].r;
const guest = "g:" + "b".repeat(64);
await db.query(
  "insert into academy.players(id,handle) values($1,'Alpha'),($2,'Bravo')",
  [a, b],
);
for (const role of ["anon", "authenticated"]) {
  await db.exec("set role " + role);
  await assert.rejects(report(a, "dawn"), /permission denied/);
  await db.exec("reset role");
}
await db.exec("set role service_role");
await assert.rejects(report(guest, "dawn"), /Player required/);
assert.equal((await report(a, "dawn")).house, "dawn");
assert.equal((await report(a, "veil")).house, "dawn");
await report(b, "frost");
await db.exec("reset role");
await db.query(
  "insert into academy.games(w,b,result) select $1,$2,'1-0' from generate_series(1,5)",
  [a, b],
);
await db.query(
  "insert into academy.games(w,b,result,rated) values($1,$2,'1/2-1/2',false),($1,$2,'cancelled',true)",
  [a, b],
);
const r = await report(a);
assert.equal(r.wars.find((x) => x.house === "dawn").points, 9);
assert.equal(r.rivals[0].wins, 5);
assert.equal(r.rivals[0].draws, 1);
assert.equal(r.career.games, 5);
assert.equal((await report(b)).rivals[0].losses, 5);
const pub = await report(guest, null, "alpha");
assert.equal(pub.rivals.length, 0);
assert.equal(pub.career.handle, "Alpha");
assert(!JSON.stringify(pub).includes(a));
await db.exec("update academy.banners set week=week-7");
assert.equal((await report(a, "veil")).house, "veil");
assert.equal((await report(a)).wars.length, 0);
console.log(
  "PASS roles, pledge lock, scoring cap, rollover, rival perspective, rated-only public profiles",
);
await db.close();
