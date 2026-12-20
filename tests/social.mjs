// Apply the same clock fixture and migrations in release order.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const fixture = readFileSync("tests/clocks.mjs", "utf8")
  .split("await db.exec(`")[1]
  .split("`);")[0];
await db.exec(fixture);
await db.exec(
  "create table academy.presence(device text primary key,who text not null,seen timestamptz not null)",
);
await db.exec(
  "create table academy.dashboard_admins(user_id uuid primary key)",
);
for (const migration of [
  "202610010004_guest_limits",
  "202612190007_clocks",
  "202612190009_contact",
  "202612190011_community",
  "202612190015_activity",
]) {
  try {
    await db.exec(
      readFileSync("supabase/migrations/" + migration + ".sql", "utf8"),
    );
  } catch (e) {
    console.error(migration, e.message, e.position, e.where);
    process.exit(1);
  }
}
for (const handle of ["Two", "Three", "Four"]) {
  await db.exec(
    "insert into auth.users default values;insert into academy.players select 'u:'||id,'" +
      handle +
      "',800 from auth.users where 'u:'||id not in(select id from academy.players)",
  );
}
const [a, b, c, d] = (
  await db.query(
    "select id from academy.players order by case handle when 'One' then 1 when 'Two' then 2 when 'Three' then 3 else 4 end",
  )
).rows.map((r) => r.id);
const run = async (s, values) => (await db.query(s, values)).rows[0].value;
const social = (actor, task, name, payload = {}) =>
  run("select public.academy_social($1,$2,$3) value", [
    actor,
    task,
    { name, ...payload },
  ]);
const play = (actor, op, args = {}) =>
  run("select public.academy_play($1,$2,$3) value", [actor, op, args]);
const chat = (actor, task, id) =>
  run("select public.academy_contact($1,$2,$3,$4) value", [
    actor,
    "d".repeat(64),
    task,
    { id },
  ]);
const guest = "g:" + "1".repeat(64);
if (process.argv.includes("--browser")) {
  const { createInterface } = await import("node:readline");
  console.log("ready");
  for await (const line of createInterface({ input: process.stdin })) {
    const { who = 0, op, task, name, ...args } = JSON.parse(line),
      actor = [a, b, c, d, guest][who];
    try {
      console.log(
        JSON.stringify(
          op === "social"
            ? await social(actor, task, name, args)
            : await play(actor, op, args),
        ),
      );
    } catch (e) {
      console.log(JSON.stringify({ error: e.message }));
    }
  }
  process.exit(0);
}
for (const role of ["anon", "authenticated"]) {
  await db.exec("set role " + role);
  await assert.rejects(social(a, "friends"), /permission denied/);
  await assert.rejects(social(a, "activity"), /permission denied/);
  await assert.rejects(
    db.query("select * from academy.friend_visibility"),
    /permission denied/,
  );
  await assert.rejects(chat(a, "my_tickets"), /permission denied/);
  await assert.rejects(
    db.query("select * from academy.connections"),
    /permission denied/,
  );
  await db.exec("reset role");
}
await db.exec("set role service_role");
await assert.rejects(social(guest, "friends"), /Choose a player/);
await assert.rejects(social(a, "follow", "One"), /Player unavailable/);
// Exercise the exact queue and presence filters in the new wrapper.
const activity = (user) => social(user, "activity");
await assert.rejects(social(guest, "listed"), /Choose a player/);
assert.equal((await activity(a)).scope, "hidden");
await social(a, "listed");
assert.equal((await activity(a)).scope, "listed");
assert.equal((await activity(a)).people.length, 0);
assert.equal((await activity(guest)).people.length, 0);
assert.deepEqual((await activity(b)).people, [
  { handle: "One", friend: false },
]);
const quick = await play(a, "queue", { seconds: 180, inc: 2, rated: true });
const q = (await activity(b)).queues[0];
assert.equal(q.handle, "One");
assert.equal(q.rated, true);
assert.equal(q.inc, 2);
assert.ok(q.ttl <= 120 && q.ttl > 0);
assert.deepEqual(Object.keys(q).sort(), [
  "friend",
  "handle",
  "inc",
  "n",
  "rated",
  "seconds",
  "ttl",
]);
assert.equal((await activity(a)).queues.length, 0);
assert.equal((await activity(guest)).queues[0].handle, null);
await social(b, "block", "One");
for (const user of [a, b])
  assert.equal((await activity(user)).people.length, 0);
assert.equal((await activity(b)).queues.length, 0);
await social(b, "unblock", "One");
await social(a, "visible");
assert.equal((await activity(b)).queues[0].handle, null);
await social(a, "follow", "Two");
assert.equal((await activity(b)).people.length, 0);
await social(b, "follow", "One");
assert.deepEqual((await activity(b)).people, [{ handle: "One", friend: true }]);
assert.equal((await activity(b)).queues[0].friend, true);
await db.exec(
  "reset role;update academy.friend_visibility set seen=now()-interval '101 seconds';set role service_role",
);
assert.equal((await activity(b)).people.length, 0);
assert.equal((await activity(b)).queues[0].handle, null);
await db.exec(
  "reset role; insert into academy.presence values('test','" +
    a +
    "',now());set role service_role",
);
assert.equal((await activity(b)).queues[0].handle, "One");
await social(a, "hidden");
assert.equal((await activity(b)).people.length, 0);
await social(a, "visible");
await activity(a);
assert.equal((await activity(b)).queues[0].handle, "One");
await db.exec(
  "reset role;update academy.games set stamp=now()-interval '121 seconds';set role service_role",
);
assert.equal((await activity(b)).queues.length, 0);
await play(a, "cancel", { id: quick.id });
const slow = await play(a, "queue", { seconds: 259200, inc: 0, rated: false });
assert.ok((await activity(b)).queues[0].ttl > 600000);
await db.exec(
  "reset role;update academy.games set stamp=now()-interval '8 days';set role service_role",
);
assert.equal((await activity(b)).queues.length, 0);
await play(a, "cancel", { id: slow.id });
const first = await play(guest, "queue", { seconds: 60, inc: 0, rated: false });
assert.equal((await activity(a)).queues[0].handle, null);
assert.equal((await activity(guest)).queues.length, 0);
await play(guest, "cancel", { id: first.id });
assert.equal((await activity(a)).queues.length, 0);
await social(b, "unfollow", "One");
console.log(
  "PASS private, friend and public visibility, no ids, stale presence, blocks, live and Daily expiry, guest, self and cancellation",
);
await social(a, "visible");
await social(a, "follow", "Two");
assert.equal((await social(b, "friends")).items[0].online, false);
await social(b, "follow", "One");
assert.equal((await social(b, "friends")).items[0].online, true);
await social(a, "hidden");
assert.equal((await social(b, "friends")).items[0].online, false);
const friend = await play(a, "friend", { seconds: 600, inc: 0 });
await assert.rejects(
  social(a, "invite_friend", "Three", { id: friend.id }),
  /Player unavailable/,
);
await social(a, "invite_friend", "Two", { id: friend.id });
assert.equal(
  (await social(a, "friends", null, { id: friend.id })).reserved,
  "Two",
);
assert.equal((await social(b, "ping")).invites, 1);
await assert.rejects(play(c, "join", { id: friend.id }), /Invite unavailable/);
assert.equal((await activity(c)).queues.length, 0);
assert.equal((await activity(b)).invites, 1);
const joined = await play(b, "join", { id: friend.id });
await chat(a, "chat_ask", friend.id);
assert.equal((await chat(b, "chat_accept", friend.id)).state, "open");
await social(b, "block", "One");
assert.equal((await chat(a, "chat_read", friend.id)).state, "closed");
await assert.rejects(social(a, "follow", "Two"), /Player unavailable/);
const [white, black] = joined.side === "w" ? [b, a] : [a, b];
const move = await play(white, "move", {
  id: friend.id,
  version: joined.version,
  move: "e2e4",
});
assert.equal(move.moves[0], "e2e4");
await play(black, "resign", { id: friend.id, version: move.version });
await assert.rejects(
  play(black, "rematch", { id: friend.id }),
  /Invite unavailable/,
);
await social(b, "unblock", "One");
await social(b, "report", "One", {
  body: "Report fixture",
  nonce: crypto.randomUUID(),
});
assert.equal((await chat(b, "my_tickets")).items.length, 1);
assert.equal((await chat(a, "my_tickets")).items.length, 0);
await social(a, "create_club", "White Knights");
await assert.rejects(social(a, "create_club", "Kings"), /Already/);
await social(c, "join_club", "White Knights");
await social(b, "create_club", "Black Rooks");
const controls = { seconds: 600, inc: 0, rated: true };
async function match(p, q) {
  await play(p, "queue", controls);
  const game = await play(q, "queue", controls);
  assert.equal((await activity(d)).queues.length, 0);
  const w = game.side === "w" ? q : p,
    b = game.side === "w" ? p : q;
  const start = await play(w, "move", {
    id: game.id,
    version: game.version,
    move: "e2e4",
  });
  await play(b, "resign", { id: game.id, version: start.version });
}
await match(a, c);
assert.equal((await social(a, "clubs")).played, 0);
await match(a, b);
await match(a, b);
const cup = await social(a, "clubs");
assert.equal(cup.played, 1);
assert.equal(cup.entries.length, 2);
assert.equal(
  cup.entries.reduce((n, v) => n + v.points, 0),
  1,
);
assert.equal(
  (await social(guest, "openings", null, { moves: [] }))[0].total,
  3,
);
assert.deepEqual(
  await social(guest, "openings", null, { moves: ["g1f3"] }),
  [],
);
await social(a, "leave_club");
assert.equal((await social(a, "clubs")).club, null);
const day = await play(a, "friend", { seconds: 86400, inc: 0 });
await play(b, "join", { id: day.id });
assert.equal(
  (await social(a, "ping")).turns + (await social(b, "ping")).turns,
  1,
);
await db.close();
console.log(
  "PASS ordered migrations, roles, mutual presence, challenges, blocks, reports, live play, clubs, cup, public counts and Daily turns",
);
