import { academyEvent } from "../supabase/functions/academy-public/rules.js";
// Exercise the actual handler with disposable Auth and PostgREST responses, without production credentials.
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { Chess } from "../assets/chess.mjs";
import { createHash } from "node:crypto";
const source = readFileSync(
  "supabase/functions/academy-public/index.ts",
  "utf8",
).replace(/^import .*$/gm, "");
let handle,
  calls = [],
  budget = true,
  valid = true,
  verified = true;
const id = crypto.randomUUID(),
  guest = "a".repeat(64);
const Deno = {
  env: {
    get: (name) =>
      name === "SUPABASE_URL" ? "https://test.invalid" : "fixture-only",
  },
  serve: (fn) => (handle = fn),
};
async function fetch(url, options) {
  assert.equal(options.headers.apikey, "fixture-only");
  if (url.endsWith("/auth/v1/user")) {
    assert.equal(options.headers.Authorization, "Bearer test");
    return Response.json(
      { id, email_confirmed_at: verified ? "now" : null },
      { status: valid ? 200 : 401 },
    );
  }
  assert.equal(options.headers.Authorization, "Bearer fixture-only");
  const data = JSON.parse(options.body);
  if (url.endsWith("/rpc/guest_budget")) return Response.json(budget);
  if (
    url.endsWith("/rpc/academy_exhibition") ||
    url.endsWith("/rpc/academy_events")
  ) {
    calls.push(data);
    if (data.task === "position")
      return Response.json({ moves: [], host: false });
    return Response.json({ ok: true });
  }
  if (url.endsWith("/rpc/academy_pick")) {
    calls.push(data);
    return Response.json(
      data.task === "position"
        ? { fen: new Chess().fen() }
        : { total: null, counts: [] },
    );
  }
  assert(
    url.endsWith("/rpc/academy_contact") || url.endsWith("/rpc/academy_social"),
  );
  calls.push(data);
  return Response.json({ state: "off", items: [] });
}
runInNewContext(stripTypeScriptTypes(source), {
  Deno,
  Chess,
  academyEvent,
  Response,
  Headers,
  TextEncoder,
  crypto,
  fetch,
});
const post = async (
  body,
  expected,
  token = true,
  origin = "https://gmacademy.app",
) => {
  const r = await handle(
    new Request("https://test.invalid", {
      method: "POST",
      headers: { origin, ...(token && { authorization: "Bearer test" }) },
      body: JSON.stringify(body),
    }),
  );
  assert.equal(r.status, expected);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert(!(await r.text()).includes("fixture-only"));
};
const preflight = await handle(new Request("https://test.invalid", {
  method: "OPTIONS",
  headers: { Origin: "https://gmacademy.app" },
}));
assert.equal(preflight.status, 200);
assert.equal(preflight.headers.get("access-control-max-age"), "600");
assert.equal(preflight.headers.get("access-control-allow-origin"), "https://gmacademy.app");
assert.equal(preflight.headers.get("cache-control"), "no-store");
const input = {
  op: "contact",
  task: "chat_read",
  id: crypto.randomUUID(),
  actor: "u:" + id,
  network_key: "fake",
  payload: { admin: true },
};
await post(input, 401,false);
for (const op of ["lobby","queue","friend","join","read","move","social","events","pick","contact"])
  await post({op,guest,rated:false},401,false);
await post({ ...input, guest }, 403, false, "https://other.invalid");
await post({ ...input, guest, id: "text" }, 400);
await post({ ...input, guest, body: "t".repeat(1001) }, 400);
await post({ ...input, guest, op: "read", body: "t".repeat(1501) }, 413);
await post({ ...input, guest, body: "t".repeat(8192) }, 413);
valid = false;
await post(input, 401, true);
valid = true;
verified = false;
await post(input, 403, true);
verified = true;
budget = false;
await post({ ...input, guest }, 429);
assert.equal(calls.length, 0);
budget = true;
await post({ ...input, guest }, 200);
assert.equal(calls[0].actor,"u:"+id);
assert.deepEqual(calls[0].payload, { id: input.id });
assert.match(calls[0].network_key, /^[a-f0-9]{64}$/);
await post({ ...input, guest, actor: "u:" + crypto.randomUUID() }, 200, true);
assert.equal(calls[1].actor, "u:" + id);
assert.equal(calls.length, 2);
console.log(
  "PASS contact handler validation, auth, network budget, server-derived identity and payload filtering",
);
await post({ ...input, op: "social", task: "friends", guest }, 401,false);
await post(
  { ...input, op: "social", task: "openings", guest, moves: ["1.e4"] },
  400,
);
await post(
  { ...input, op: "social", task: "openings", guest, moves: ["e2e4"] },
  200,
);
await post(
  { ...input, op: "social", task: "follow", name: "Opponent", guest },
  200,
  true,
);
assert.equal(calls[3].actor, "u:" + id);
assert.deepEqual(calls[3].payload, { id: input.id, name: "Opponent" });
await post({ op: "social", task: "listed", guest }, 401,false);
await post({ op: "social", task: "activity", guest, actor: "u:" + id }, 200);
assert.equal(calls.at(-1).actor,calls[0].actor);
assert.deepEqual(calls.at(-1).payload,{});
console.log("PASS social guest gates and authenticated actor isolation");

const pick = {
  op: "pick",
  task: "vote",
  date: "2026-12-19",
  puzzle: "00Fp8",
  move: "e2e4",
  guest,
  actor: "fake",
  fen: "fake",
};
await post(pick, 401,false);
await post({ ...pick, task: "insights" }, 401,false);
await post({ ...pick, task: "record" }, 403, true);
await post({ ...pick, move: "e2e5" }, 400, true);
assert.equal(calls.at(-1).task, "position");
await post(pick, 200, true);
assert.deepEqual(calls.at(-1), {
  actor: "u:" + id,
  task: "record",
  target: pick.date,
  puzzle_id: pick.puzzle,
  uci: "e2e4",
});
await post({ ...pick, task: "results" }, 200);
assert.equal(calls.at(-1).uci, null);
console.log(
  "PASS legal voting only on server board, guest and task restrictions",
);

const round = {
  op: "exhibition",
  task: "vote",
  seq: 0,
  id: crypto.randomUUID(),
  move: "d2d4",
  actor: "fake",
  guest,
  side: "w",
  payload: { outcome: "1-0" },
  result: "1-0",
};
await post(round, 401,false);
await post({ ...round, move: "d2d6" }, 400, true);
assert.equal(calls.at(-1).task, "position");
await post(round, 200, true);
assert.deepEqual(calls.at(-1), {
  actor: "u:" + id,
  task: "vote",
  target: round.id,
  expected: 0,
  payload: { uci: "d2d4", san: "d4" },
});
await post({ op: "events", task: "approve", id: round.id, guest }, 401,false);
await post(
  {
    op: "events",
    task: "submit",
    nonce: round.id,
    guest,
    start: 0,
    line: ["e2e5"],
  },
  400,
  true,
);
console.log(
  "PASS exhibition identity and hidden result fields, legal moves and creator controls",
);
for (const task of ["chat_ask","chat_accept","chat_send"]) {
  await post({...input,task,topic:"age13_265",body:"Good game",nonce:crypto.randomUUID()},200);
  assert.equal(calls.at(-1).payload.topic,"age13_265");
  assert.equal(calls.at(-1).payload.admin,undefined);
}
console.log("PASS signed match chat age acknowledgement reaches the server");
