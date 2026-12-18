import { Chess } from "../assets/chess.mjs";
import { command } from "../supabase/functions/academy-play/rules.js";
import { start, call } from "./game-db.mjs";
import assert from "node:assert/strict";
const db = await start();
const rpc = call(db);
const [a, b, c] = [1, 2, 3].map(
  (i) => "u:00000000-0000-0000-0000-00000000000" + i,
);
const guest = "g:" + "f".repeat(64);
const act = (user, op, params = {}) =>
  command(Chess, rpc, user, { op, ...params });
const ctrl = { seconds: 180, inc: 2, rated: true };
try {
  for (const [i, u] of [a, b, c].entries()) {
    await db.query("insert into auth.users(id) values ($1)", [u.slice(2)]);
    await act(u, "profile", { name: "Player" + i });
  }
  await db.exec("set role authenticated");
  await assert.rejects(rpc(a, "lobby"), /permission denied/);
  await assert.rejects(
    db.query("select * from academy.games"),
    /permission denied/,
  );
  await db.exec("reset role");
  await assert.rejects(act(guest, "queue", ctrl), /Sign in/);
  const room = await act(a, "queue", ctrl);
  await assert.rejects(act(a, "queue", ctrl), /Resume/);
  await assert.rejects(act(c, "join", room), /unavailable/);
  const joined = await act(b, "queue", ctrl);
  assert.equal(joined.id, room.id);
  assert.equal(joined.rated, true);
  const white = joined.side === "w" ? b : a,
    black = white === b ? a : b;
  const read = (u, r) => act(u, "read", r);
  await assert.rejects(read(c, room), /unavailable/);
  await assert.rejects(act(black, "move", { ...joined, move: "e7e5" }), /turn/);
  await assert.rejects(
    act(white, "move", { ...joined, move: "e2e5" }),
    /Invalid/,
  );
  let g = joined;
  for (const [u, m] of [
    [white, "f2f3"],
    [black, "e7e5"],
    [white, "g2g4"],
    [black, "d8h4"],
  ]) {
    g = await act(u, "move", { ...g, move: m, outcome: "1-0", actor: c });
    if (m === "f2f3") {
      assert.equal(g.result, null);
      assert(g.white_ms > 180000);
      await assert.rejects(act(white, "move", { ...joined, move: m }), /Stale/);
    }
  }
  assert.equal(g.reason, "Checkmate");
  assert.equal(g.result, "0-1");
  await act(white, "resign", g);
  assert.equal((await act(black, "lobby")).rating, 1216);
  assert.equal(
    (await act(white, "leaders", { period: "day" })).leaders[0].points,
    1,
  );
  const rematch = await act(white, "rematch", g);
  await assert.rejects(act(c, "join", rematch), /unavailable/);
  g = await act(black, "join", rematch);
  assert(!g.rated);
  assert.equal(g.side, "w");
  g = await act(white, "offer", g);
  await assert.rejects(act(white, "accept", g), /unavailable/);
  g = await act(black, "accept", g);
  assert.equal(g.result, "1/2-1/2");
  g = await act(guest, "friend", ctrl);
  assert(!g.rated);
  g = await act(a, "join", g);
  await db.query(
    "update academy.games set stamp=now()-interval '5 minutes' where id=$1",
    [g.id],
  );
  assert.equal((await read(a, g)).reason, "Time");
  g = await act(b, "friend", ctrl);
  assert.equal((await act(b, "cancel", g)).result, "cancelled");
  for (let i = 0; i < 3; i++) {
    await act(a, "queue", ctrl);
    const match = await act(b, "queue", ctrl);
    await act(a, "resign", match);
  }
  assert.equal(
    (
      await db.query(
        "select early_resignations::int as n from academy.rating_review",
      )
    ).rows[0].n,
    3,
  );
  await db.exec("set role authenticated");
  await assert.rejects(
    db.query("select * from academy.rating_review"),
    /permission denied/,
  );
  await db.exec("reset role");
  await db.query("delete from auth.users where id=$1", [black.slice(2)]);
  await assert.rejects(act(black, "lobby"), /Verify/);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from academy.players where id=$1",
        [black],
      )
    ).rows[0].n,
    0,
  );
  console.log(
    "Database, access, clocks, ranked matching, moves, results and rematch passed",
  );
} finally {
  await db.close();
}
