import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const db = new PGlite();
const val = async (sql) => (await db.query(sql)).rows[0]?.v;
await db.exec(`create schema auth;create schema academy;create role anon;create role authenticated;
create table auth.users(id uuid default gen_random_uuid(),email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql as 'select id from auth.users limit 1';
create table academy.players(id text primary key,handle text,rating integer);
create table academy.player_regions(user_id uuid,code text);
insert into auth.users default values;
insert into academy.players select 'u:'||id,'Fixture' from auth.users;
insert into academy.player_regions select id,'US' from auth.users;`);
await db.exec(
  readFileSync("supabase/migrations/202612190005_rush.sql", "utf8"),
);
await db.exec(
  execFileSync("node", ["tools/rush-bank.mjs"], { encoding: "utf8" }),
);
await db.exec(
  readFileSync("supabase/migrations/202612190006_phases.sql", "utf8"),
);
assert.equal(await val("select count(*)::int v from academy.rush_bank"), 1395);
await db.exec("set role anon");
await assert.rejects(
  val("select public.rush_play('start','3') v"),
  /permission/,
);
await db.exec("set role authenticated");
await assert.rejects(
  db.exec("update academy.rush_runs set score=100"),
  /permission/,
);
await assert.rejects(val("select line v from academy.rush_bank"), /permission/);
const call = (action, kind = "3", r = {}, m = "") =>
  val(
    `select public.rush_play('${action}','${kind}',${r.id ? "'" + r.id + "'" : "null"},${r.seq ?? "null"},'${m}') v`,
  );
assert.ok((await call("start")).error);
await db.exec("reset role;update auth.users set email_confirmed_at=now()");
for (const mode of ["3", "5", "survival"]) {
  let r = await call("start", mode);
  assert.ok(
    Math.abs(r.remaining - { 3: 180000, 5: 300000, survival: 86400000 }[mode]) <
      1500,
  );
  assert.equal((await call("start")).id, r.id);
  assert.equal((await call("resume")).fen, r.fen);
  assert.ok(!r.line);
  const age = () =>
    db.exec(
      "update academy.rush_runs set touched=now()-interval '1 second' where ended is null",
    );
  let seen = new Set();
  while (!r.score) {
    await age();
    let m = await val(
      "select line[ply+1] v from academy.rush_bank b join academy.rush_runs a on b.id=a.seen[cardinality(a.seen)] where ended is null",
    );
    const old = r;
    seen.add(r.fen);
    r = await call("move", mode, r, m);
    assert.ok((await call("move", mode, old, m)).error);
    assert.ok(r.seq === old.seq + 1);
  }
  assert.equal(r.score, 1);
  assert.ok(!seen.has(r.fen));
  for (let i = 1; i <= 3; i++) {
    await age();
    r = await call("move", mode, r, "a1a1");
    assert.equal(r.strikes, i);
  }
  assert.equal(r.status, "done");
  for (const span of ["day", "week", "all"]) {
    const board = await val(`select public.rush_board('${mode}','${span}') v`);
    assert.equal(board[0].score, 1);
    assert.equal(board[0].place, 1);
    assert.ok(board[0].mine);
  }
  r = await call("start", mode);
  await db.exec(
    "update academy.rush_runs set deadline=now()-interval '1 second' where ended is null",
  );
  assert.equal((await call("move", mode, r, "a2a3")).status, "done");
}
const [first, second] = await Promise.all([
  call("start", "3"),
  call("start", "5"),
]);
assert.equal(first.id, second.id);
await assert.rejects(
  db.exec(
    "insert into academy.rush_runs(player,mode,started,deadline,touched) select player,mode,started,deadline,touched from academy.rush_runs where ended is null",
  ),
  /rush_one_open/,
);
await db.exec(
  "update academy.rush_runs set touched=now()+interval '1 second' where ended is null",
);
assert.match((await call("move", "3", first, "a2a3")).error, /Too fast/);
assert.equal((await call("finish", "3", first)).status, "done");
for (let i = 0; i < 5; i++) {
  const next = await call("start");
  assert.equal((await call("finish", "3", next)).status, "done");
}
assert.match((await call("start")).error, /Too many/);
await db.exec(
  "update academy.rush_runs set started=now()-interval '2 minutes'",
);
for (const mode of ["3", "5", "survival"])
  for (const phase of ["opening", "middle", "end"]) {
    let r = await call("start", mode + ":" + phase);
    assert.equal(r.phase, phase);
    assert.equal(
      await val(
        "select phase v from academy.rush_bank where fen='" + r.fen + "'",
      ),
      phase,
    );
    const kind = mode + ":" + phase;
    assert.deepEqual(
      await val("select public.rush_board('" + kind + "','all') v"),
      [],
    );
    while (!r.score) {
      await db.exec(
        "update academy.rush_runs set touched=now()-interval '1 second' where ended is null",
      );
      const move = await val(
        "select line[ply+1] v from academy.rush_bank b join academy.rush_runs a on b.id=a.seen[cardinality(a.seen)] where ended is null",
      );
      r = await call("move", kind, r, move);
      assert.equal(r.phase, phase);
    }
    await call("finish", kind, r);
    for (const span of ["day", "week", "all"]) {
      const rows = await val(
        "select public.rush_board('" + kind + "','" + span + "') v",
      );
      assert.equal(rows[0].score, 1);
    }
  }
await db.exec("delete from academy.players");
for (const n of [400, 800, 1200, 1600]) {
  assert.equal(
    await val("select public.academy_first_profile('Tester',9999) v"),
    false,
  );
  assert.equal(
    await val("select public.academy_first_profile('Tester'," + n + ") v"),
    true,
  );
  assert.equal(
    await val("select public.academy_first_profile('Other',800) v"),
    false,
  );
  assert.equal(await val("select rating v from academy.players"), n);
  await db.exec("delete from academy.players");
}
await db.close();
console.log("Rush database passed");
