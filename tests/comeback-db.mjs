import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Chess } from "../assets/chess.mjs";
import { position } from "../supabase/functions/comeback-create/validate.mjs";
const db = new PGlite();
await db.exec(
  "create schema gm;create role anon;create role authenticated;create role service_role bypassrls;create table gm.games(id uuid primary key);create table gm.profiles(user_id uuid primary key);",
);
const sql = fs.readFileSync(
  "supabase/migrations/20261231102000_shared_comebacks.sql",
  "utf8",
);
await db.exec(sql);
for (const [, fen] of sql.matchAll(/^\(\d, '([^']+)'/gm))
  assert(!new Chess(fen).isGameOver());
const pos = {
  before: new Chess().fen(),
  played: "f2f3",
  cp: -101,
  odds: 32,
  opening: "",
};
const { p_fen } = position(Chess, pos);
assert.throws(() => position(Chess, { ...pos, played: "a1b2" }));
const publish = "select publish_comeback('" + p_fen + "',-101,32,'') id";
const one = async (q) => (await db.query(q)).rows[0];
await db.exec("set role service_role");
const { id } = await one(publish);
assert.equal(id, (await one(publish)).id);
for (const role of ["anon", "authenticated"]) {
  await db.exec("reset role;set role " + role);
  for (const q of [
    publish,
    "select creator_id from comeback_challenges",
    "update comeback_challenges set saves_count=99",
    "delete from comeback_challenges",
  ])
    await assert.rejects(one(q), /permission denied/);
  const today = "select daily_comeback() id";
  assert.deepEqual(await one(today), await one(today));
  for (const ok of [true, false])
    await one("select record_comeback_attempt('" + id + "'," + ok + ")");
}
assert.deepEqual(
  await one(
    "select player_color,saves_count,attempts_count from comeback_challenges where id='" +
      id +
      "'",
  ),
  { player_color: "w", saves_count: 2, attempts_count: 4 },
);
await db.close();
console.log("PASS SQL, grants, validation, deduplication, rotation, results");
