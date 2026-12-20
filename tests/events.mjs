import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { academyEvent } from "../supabase/functions/academy-public/rules.js";
const db = new PGlite();
const read = (n) => readFileSync(n, "utf8");
const run = async (txt, values) => (await db.query(txt, values)).rows[0]?.v;
const exec = async (sql) => {
  try {
    await db.exec(sql);
  } catch (e) {
    console.error(e.message, e.where, e.position);
    throw Error("fixture");
  }
};
await exec(
  read("tests/clocks.mjs").split("await db.exec(`")[1].split("`);")[0],
);
await exec(`create schema cron;
create table cron.tasks(name text,period text,command text);
create function cron.schedule(text,text,text) returns void language sql as $$insert into cron.tasks values($1,$2,$3)$$;
create table academy.dashboard_admins(user_id uuid primary key references auth.users(id));
insert into academy.dashboard_admins select id from auth.users;
create table academy.sprint_attempts(player text,event_day date,status text);
create table academy.rush_bank(id text,fen text,rating int,line text[]);
`);
await db.query(
  "insert into academy.rush_bank select r->>0,r->>1,(r->>3)::int,array(select jsonb_array_elements_text(r->2)) from jsonb_array_elements($1) r",
  [read("assets/problems.json")],
);
for (const m of [
  "202610010004_guest_limits",
  "202610010006_kingdom",
  "202612190007_clocks",
  "202612190009_contact",
  "202612190010_contact_cleanup",
  "202612190011_community",
  "202612190012_daily_pick",
  "202612190013_exhibition",
  "202612190014_academy_events",
])
  await exec(read("supabase/migrations/" + m + ".sql"));
for (const name of ["Two", "Three", "Four"])
  await exec(
    "insert into auth.users default values;insert into academy.players select 'u:'||id,'" +
      name +
      "',800 from auth.users where 'u:'||id not in(select id from academy.players)",
  );
const [owner, a, b, c] = (
    await db.query(
      "select id from academy.players order by case handle when 'One' then 1 when 'Two' then 2 when 'Three' then 3 else 4 end",
    )
  ).rows.map((x) => x.id),
  guest = "g:" + "f".repeat(64);
const call = async (name, args) =>
  name === "academy_exhibition"
    ? run("select public.academy_exhibition($1,$2,$3,$4,$5) v", [
        args.actor,
        args.task,
        args.target,
        args.expected,
        args.payload,
      ])
    : run("select public.academy_events($1,$2,$3) v", [
        args.actor,
        args.task,
        args.payload,
      ]);
const request = (actor, input) => academyEvent(Chess, call, actor, input);
const match = (who, task, args = {}) =>
  request(who, { op: "exhibition", task, ...args });
const feature = (who, task, args = {}) =>
  request(who, { op: "events", task, ...args });
const expire = async () =>
  await exec(
    "reset role;update academy.exhibitions set deadline=now()-interval '1 second' where deadline is not null;select academy.settle_exhibition();set role service_role",
  );
await exec("set role service_role");
if (process.argv.includes("--browser")) {
  const { createInterface } = await import("node:readline");
  console.log("ready");
  for await (const line of createInterface({ input: process.stdin })) {
    const { who, ...input } = JSON.parse(line);
    try {
      if (input.op === "test-time") {
        await expire();
        console.log("{}");
      } else
        console.log(
          JSON.stringify(await request([owner, a, b, c, guest][who], input)),
        );
    } catch (e) {
      console.log(JSON.stringify({ error: e.message }));
    }
  }
  process.exit(0);
}
for (const role of ["anon", "authenticated"]) {
  await exec("reset role;set role " + role);
  await assert.rejects(match(owner, "read"), /denied/);
  await assert.rejects(feature(owner, "library"), /denied/);
  await assert.rejects(
    db.query("select * from academy.exhibition_votes"),
    /denied/,
  );
  await assert.rejects(
    db.query("select * from academy.creator_lessons"),
    /denied/,
  );
  await exec("reset role");
}
await exec("set role service_role");
const empty = await match(guest, "read");
assert.equal(empty.game?.id, undefined);
await assert.rejects(match(a, "start", { side: "b" }), /Owner only/);
const g = (await match(owner, "start", { side: "b" })).game;
let arg = {
  id: g.id,
  seq: 0,
  move: "f2f3",
  outcome: "1-0",
  san: "injected",
  note: "forgery",
  deadline: "0001-01-01",
};
await assert.rejects(match(owner, "start", { side: "w" }), /Stale/);
await assert.rejects(match(guest, "vote", arg), /Verify/);
await assert.rejects(match(owner, "vote", arg), /Wait/);
await assert.rejects(
  match(a, "vote", { ...arg, move: "f2f5" }),
  /Invalid move/,
);
assert.equal((await match(a, "vote", arg)).notice, "recorded");
assert.equal((await match(a, "vote", { ...arg, move: "e2e4" })).mine, "f2f3");
await match(b, "vote", arg);
await match(c, "vote", { ...arg, move: "e2e4" });
assert(!JSON.stringify(await match(owner, "read")).includes("f2f3"));
await expire();
let next = await match(guest, "read");
assert.equal(next.game.plies[0].san, "f3");
assert.equal(next.game.plies[0].votes[0].votes, 2);
assert.equal(next.game.deadline, null);
assert.equal(next.game.result, null);
assert(!next.game.plies[0].note);
await assert.rejects(match(a, "vote", arg), /Stale/);
await assert.rejects(
  match(a, "reply", { ...arg, seq: 1, move: "e7e5" }),
  /Wait/,
);
next = await match(owner, "reply", {
  ...arg,
  seq: 1,
  move: "e7e5",
  note: "Control the center.",
});
assert.equal(next.game.plies[1].note, "Control the center.");
await expire();
next = await match(a, "read");
assert.equal(next.game.plies.length, 2);
assert.equal(next.game.extensions, 1);
await match(a, "vote", { ...arg, seq: next.game.revision, move: "g2g4" });
await expire();
next = await match(owner, "reply", { ...arg, seq: 4, move: "d8h4" });
assert.equal(next.game.reason, "Checkmate");
assert.equal(next.game.result, "0-1");
assert.equal((await match(a, "summary")).active, false);
const second = await match(owner, "start", { id: g.id, side: "w" });
assert.equal((await match(guest, "read", { id: g.id })).game.result, "0-1");
await match(owner, "resign", { id: second.game.id, seq: 0 });
const input = {
  title: "Free chess",
  prompt: "Find a strong move.",
  explanation: "Get the knight into play.",
  nonce: crypto.randomUUID(),
  line: ["e2e4", "e7e5", "g1f3"],
  start: 2,
};
await assert.rejects(
  feature(a, "submit", { ...input, line: ["e2e5"], start: 0 }),
  /Invalid move/,
);
await feature(a, "submit", input);
await feature(a, "submit", input);
const list = await feature(owner, "moderate");
assert.equal(list.items.length, 1);
const id = list.items[0].id;
assert.equal((await feature(guest, "library")).items.length, 0);
await assert.rejects(feature(b, "moderate"), /Access denied/);
await assert.rejects(feature(a, "approve", { id }), /Access denied/);
await feature(owner, "approve", { id });
assert.equal((await feature(guest, "lesson", { id })).items.length, 1);
await feature(b, "report_lesson", {
  id,
  nonce: crypto.randomUUID(),
  body: "Fixture report",
});
await assert.rejects(feature(b, "withdraw", { id }), /Lesson unavailable/);
await feature(owner, "remove", { id });
assert.equal((await feature(guest, "library")).items.length, 0);
await exec(`reset role;insert into academy.sprint_attempts values ('${a}',current_date,'solved'),('${b}',current_date,'review');
insert into academy.games(w,b,kind,rated,stamp,moves,result,seconds,inc,reason)
values('${a}','${b}','queue',true,now()-interval '1 month',array['f2f3','e7e5','g2g4','d8h4'],'0-1',600,0,'Checkmate');
select academy.seal_championships();select academy.seal_championships();set role service_role`);
assert.equal((await feature(a, "boss")).damage, 1);
assert.equal((await feature(b, "boss")).mine, 0);
assert.equal((await feature(b, "season")).trophies[0].place, 1);
assert.equal((await feature(b, "rivalries")).items[0].wins, 1);
assert.equal((await feature(c, "rivalries")).items.length, 0);
assert.equal((await feature(a, "road")).history.length, 1);
assert.equal((await feature(guest, "road")).history.length, 0);
await db.close();
console.log(
  "PASS all staged migrations, owner isolation, stale and duplicate votes, hidden ballots, zero-turn extension, legal moves, mate, archive, moderation, boss, sealed trophies, rivalries and private history",
);
