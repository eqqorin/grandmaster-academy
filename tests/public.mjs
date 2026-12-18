// Run the production handler against disposable PostgreSQL and simulated Auth.
import { stripTypeScriptTypes } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { command } from "../supabase/functions/academy-play/rules.js";
import { start, call } from "./game-db.mjs";
const db = await start(),
  rpc = call(db);
await db.exec(
  readFileSync("supabase/migrations/202610010004_guest_limits.sql", "utf8"),
);
const users = {};
for (const n of [1, 2]) {
  const id = "00000000-0000-0000-0000-00000000000" + n;
  await db.query("insert into auth.users(id) values ($1)", [id]);
  users["Bearer test" + n] = { id, email_confirmed_at: "confirmed" };
}
let handler;
const Deno = {
  env: { get: () => "fixture" },
  serve(fn) {
    handler = fn;
  },
};
async function mockFetch(url, opts) {
  if (url.endsWith("/user")) {
    const token = opts.headers.Authorization;
    if (token === "Bearer pending")
      return Response.json({ id: users["Bearer test1"].id });
    return users[token]
      ? Response.json(users[token])
      : Response.json({}, { status: 401 });
  }
  const body = JSON.parse(opts.body);
  if (url.endsWith("/guest_budget"))
    return Response.json(
      (
        await db.query("select public.guest_budget($1,$2,$3) ok", [
          body.network_key,
          body.player_key,
          body.creating,
        ])
      ).rows[0].ok,
    );
  assert(url.endsWith("/academy_play"));
  return Response.json(await rpc(body.actor, body.op, body.args));
}
const code = readFileSync(
  "supabase/functions/academy-public/index.ts",
  "utf8",
).replace(/^import .*$/gm, "");
new Function("Deno", "fetch", "Chess", "command", stripTypeScriptTypes(code))(
  Deno,
  mockFetch,
  Chess,
  command,
);
const origin = "https://eqqorin.github.io";
async function play(token, op, args = {}, status = 200, site = origin) {
  const headers = { origin: site };
  if (token) headers.authorization = "Bearer " + token;
  const r = await handler(
    new Request("https://test.invalid", {
      method: "POST",
      headers,
      body: JSON.stringify({ guest: "f".repeat(64), op, ...args }),
    }),
  );
  const data = await r.json();
  assert.equal(r.status, status, JSON.stringify(data));
  return data;
}
try {
  await play(null, "queue", {}, 403);
  await play(null, "queue", { rated: true }, 403);
  const casual = { seconds: 180, inc: 2, rated: false };
  const waiting = await play(null, "queue", casual);
  const paired = await play(null, "queue", {
    ...casual,
    guest: "a".repeat(64),
  });
  assert.equal(paired.id, waiting.id);
  assert.equal(paired.rated, false);
  assert.equal(paired.waiting, false);
  await play(null, "resign", { id: paired.id, version: paired.version });
  await play("pending", "queue", {}, 403);
  await play("invalid", "lobby", {}, 401);
  await play(
    "test1",
    "profile",
    { name: "Rejected" },
    403,
    "https://example.org",
  );
  for (const i of [1, 2])
    await play("test" + i, "profile", { name: "Player" + i });
  for (const rated of [false, true]) {
    const options = { seconds: 300, inc: 0, rated };
    const first = await play("test1", "queue", options);
    const second = await play("test2", "queue", options);
    assert.equal(first.id, second.id);
    assert.equal(second.rated, rated);
    await play("test2", "resign", { id: second.id, version: second.version });
    const board = await play(null, "leaders", { period: "day" });
    assert.equal(board.leaders.length, rated ? 2 : 0);
    if (rated) assert.equal(board.leaders[0].handle, "Player1");
    assert.equal((await play("test1", "lobby")).rating, rated ? 1216 : 1200);
  }
  console.log(
    "Origin, verification, guest restrictions, casual and rated pairing, public standings passed",
  );
} finally {
  await db.close();
}
