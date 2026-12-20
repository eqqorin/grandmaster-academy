import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { Chess } from "../assets/chess.mjs";
import {
  schedule,
  saveRound,
  nextReview,
  posKey,
  dateKey,
  pool,
  focusOptions,
  publicCard,
} from "../comeback.js";
const rows = JSON.parse(readFileSync("assets/problems.json", "utf8"));
const bank = pool(rows);
let s = { history: [], memory: [], level: 800 };
const set = new Set();
for (let d = 20500; d < 20845; d++) {
  const focus = Object.keys(focusOptions)[d % 4],
    day = d;
  const cards = schedule({ bank, day, focus, ...s });
  set.add(cards[2].id);
  assert.equal(new Set(cards.map((c) => posKey(c.fen))).size, 3);
  assert.equal(cards[2].id, bank.publicBoard(d + 345).at(0));
  if (focus !== "auto") assert(focusOptions[focus][1].includes(cards[1].theme));
  const results = cards.map((_, i) => ({ clean: (d + i) % 4 !== 0 }));
  const next = saveRound(s, d, cards, results);
  assert.equal(saveRound(next, d, cards, results), next);
  assert(next.level >= 650 && next.level <= 1800);
  s = next;
}
assert.equal(set.size, 345);
const me = {
  fen: "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1",
  theme: "Missed checkmate",
  bestU: "f7g7",
  san: "Qe7",
};
const chosen = schedule({ bank, day: 22000, personal: [me] });
assert.equal(chosen[0].id, "mine");
assert.equal(chosen[1].theme, "mateIn2");
let memory = [];
for (const [day, due, clean] of [
  [1, 2, true],
  [2, 5, true],
  [5, 12, true],
  [12, 33, true],
  [33, 34, false],
  [34, 35, true],
]) {
  memory = nextReview(memory, chosen[0], day, clean);
  assert.equal(memory[0].due, due);
  assert.equal(nextReview(memory, chosen[0], day, !clean), memory);
}
const db = new PGlite(),
  uid = () => crypto.randomUUID();
const people = [uid(), uid(), uid(), uid(), uid()];
await db.exec(`
create schema cron;create schema academy;create schema auth;
create role anon;create role authenticated;create role service_role;
create table cron.tasks(name text,period text,command text);
create function cron.schedule(text,text,text) returns void language sql as $$insert into cron.tasks values($1,$2,$3)$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
create table academy.dashboard_admins(user_id uuid primary key);
create table academy.rush_bank(id text,fen text,rating int,line text[]);
insert into auth.users values${people.map((id, i) => "('" + id + "'," + (i === 4 ? "null" : "now()") + ")").join(",")};
insert into academy.dashboard_admins values('${people[3]}');`);
await db.query(
  "insert into academy.rush_bank select r->>0,r->>1,(r->>3)::int,array(select jsonb_array_elements_text(r->2)) from jsonb_array_elements($1) r",
  [JSON.stringify(rows)],
);
try {
  await db.exec(
    readFileSync("supabase/migrations/202612190012_daily_pick.sql", "utf8"),
  );
} catch (e) {
  console.log(e.message, e.where, e.position);
  process.exit(1);
}
for (const { slot, puzzle, fen } of (
  await db.query("select * from academy.pick_calendar")
).rows) {
  assert.equal(puzzle, bank.publicBoard(slot)[0]);
  assert.equal(fen, bank.publicBoard(slot)[1]);
}
const day = (
  await db.query(
    "select (now() at time zone 'UTC')::date-date '1970-01-01' as d",
  )
).rows[0].d;
const card = publicCard(bank.publicBoard(day)),
  options = new Chess(card.fen).moves({ verbose: true });
const guest = "g:" + "a".repeat(64),
  query = async (i, task = "results", uci = null, d = day, id = card.id) =>
    (
      await db.query("select public.academy_pick($1,$2,$3,$4,$5) as value", [
        i === -1 ? guest : "u:" + people[i],
        task,
        dateKey(d),
        id,
        uci,
      ])
    ).rows[0].value;
for (const role of ["anon", "authenticated"]) {
  await db.exec("set role " + role);
  await assert.rejects(query(0, "record", options[0].lan), /permission denied/);
  await assert.rejects(
    db.query("select * from academy.pick_choices"),
    /permission denied/,
  );
  await db.exec("reset role");
}
await db.exec("set role service_role");
await assert.rejects(query(-1, "record", options[0].lan), /Poll unavailable/);
await assert.rejects(query(4, "record", options[0].lan), /Access denied/);
await assert.rejects(query(0, "insights"), /Access denied/);
await assert.rejects(
  query(0, "position", null, day, "wrong"),
  /Poll unavailable/,
);
for (const offset of [-1, 1])
  await assert.rejects(
    query(
      0,
      "record",
      options[0].lan,
      day + offset,
      bank.publicBoard(day + offset)[0],
    ),
    /Poll unavailable/,
  );
assert.equal((await query(0, "position")).fen, card.fen);
const opt = options[0].lan,
  second = options[1].lan;
assert.equal((await query(0, "record", opt)).mine, opt);
assert.equal((await query(0, "record", second)).mine, opt);
assert.equal((await query(1, "record", second)).total, null);
assert.deepEqual((await query(-1)).counts, []);
await query(2, "record", opt);
const vote = await query(-1);
assert.deepEqual(vote.counts, [
  { move: opt, votes: 2 },
  { move: second, votes: 1 },
]);
assert.equal(vote.mine, null);
assert.equal(vote.total, 3);
await db.exec("reset role");
for (const days of [1, 3, 9, 32])
  await db.query(
    "insert into academy.pick_choices values(current_date-$1::int,$2,$3)",
    [days, people[0], opt],
  );
assert.deepEqual(await query(3, "insights"), {
  participants: 1,
  ballots: 2,
  repeat: 1,
  returning: 1,
});
await db.exec(
  (await db.query("select command from cron.tasks")).rows[0].command,
);
assert.equal(
  (await db.query("select count(*)::int n from academy.pick_choices")).rows[0]
    .n,
  6,
);
await db.close();
console.log(
  "PASS 345 daily sets and identical SQL schedule, theme selection, spaced reviews, role restrictions, ballot privacy, duplicate prevention, insights and retention SQL",
);
