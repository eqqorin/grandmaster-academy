import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../assets/chess.mjs";
import { command } from "../supabase/functions/academy-public/rules.js";
const db = new PGlite();
await db.exec(`create schema academy; create schema auth;create role anon;create role authenticated;create role service_role;
create table auth.users(id uuid primary key default gen_random_uuid(),email_confirmed_at timestamptz default now());
create table academy.players(id text primary key,handle text unique,rating int default 800);
create table academy.games(id uuid primary key default gen_random_uuid(),w text,b text,reserved text,kind text,rated boolean default false,
seconds int check(seconds in (60,180,300,600,900,1800)),inc int check(inc in (0,2,5,10)),moves text[] default '{}',
white_ms bigint,black_ms bigint,stamp timestamptz default clock_timestamp(),result text,reason text,delta int default 0,offer text,version int default 0);
CREATE OR REPLACE FUNCTION academy.save_game(g academy.games)
 RETURNS academy.games
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 update academy.games set w=g.w,b=g.b,stamp=g.stamp,moves=g.moves,
 white_ms=g.white_ms,black_ms=g.black_ms,result=g.result,reason=g.reason,
 delta=g.delta,offer=g.offer,version=g.version+1 where id=g.id and version=g.version
 returning * into strict g;
 -- Notifications carry no game state. Clients always re-read through authorization.
 begin
   perform realtime.send(jsonb_build_object('v',g.version),'changed','academy:'||g.id,false);
 exception when others then null; end;
 return g;
end $function$
;
insert into auth.users default values;
insert into academy.players select 'u:'||id,'One',800 from auth.users;`);
await db.exec(
  readFileSync("supabase/migrations/202612190007_clocks.sql", "utf8"),
);
await db.exec(
  "insert into auth.users default values;insert into academy.players select 'u:'||id,'Two',800 from auth.users where 'u:'||id not in(select id from academy.players)",
);
const [a, b] = (await db.query("select id from academy.players")).rows.map(
  (p) => p.id,
);
const rpc = async (actor, op, args) =>
  (await db.query("select public.academy_play($1,$2,$3) x", [actor, op, args]))
    .rows[0].x;
const act = (actor, op, opts = {}) =>
  command(Chess, rpc, actor, { op, ...opts });
const lobby = (who) => act(who, "lobby");
const day = 86400;
const queue = (who, seconds, inc = 0) =>
  act(who, "queue", { seconds, inc, rated: true });
if(process.argv.includes("--browser")){
  const {createInterface}=await import('node:readline');
  console.log('ready');
  for await(const line of createInterface({input:process.stdin})){
    const input=JSON.parse(line);
    try{
      const actor=input.who===1?b:a;
      console.log(JSON.stringify(await command(Chess,rpc,actor,input)));
    }catch(e){console.log(JSON.stringify({error:e.message}))}
  }
  await db.close();
  process.exit(0);
}
await assert.rejects(queue(a, 31), /Unknown time/);
await assert.rejects(queue(a, day, 1), /Unknown time/);
await assert.rejects(
  act("g:" + "a".repeat(64), "friend", { seconds: day, inc: 0 }),
  /Sign in/,
);
const d = await queue(a, day);
await assert.rejects(queue(a, day), /Already in/);
const joined = await queue(b, day);
assert.equal(joined.id, d.id);
const w = joined.side === "w" ? b : a,
  black = w === a ? b : a;
let friend = await act(a, "friend", { seconds: 3 * day, inc: 0 });
await act(b, "join", { id: friend.id });
const list = await lobby(w);
assert.equal(list.daily.length, 2);
assert.equal(list.active, null);
assert.ok(list.daily.find((x) => x.id === d.id).mine);
const live = await queue(a, 180, 2);
assert.equal((await queue(b, 180, 2)).id, live.id);
assert.equal((await lobby(a)).active, live.id);
await assert.rejects(queue(a, 300), /Resume/);
await db.query(
  "update academy.games set stamp=now()-interval '12 hours' where id=$1",
  [d.id],
);
const move = { id: d.id, version: joined.version, move: "e2e4" };
await assert.rejects(act(black, "move", move), /Wait/);
await assert.rejects(act(w, "move", { ...move, move: "e2e5" }), /Invalid move/);
const after = await act(w, "move", move);
assert.equal(after.white_ms, day * 1000);
assert.equal(after.black_ms, day * 1000);
await assert.rejects(act(w, "move", move), /Stale/);
await db.query(
  "update academy.games set stamp=now()-interval '25 hours' where id=$1",
  [d.id],
);
await db.exec("select academy.expire_daily();select academy.expire_daily()");
assert.equal((await act(w, "read", { id: d.id })).result, "1-0");
const { ratings } = await lobby(w);
assert.equal(ratings.Daily, 816);
assert.equal(ratings.Blitz, 800);
assert.equal((await lobby(black)).ratings.Daily, 784);
assert.equal((await lobby(w)).daily.length, 1);
await act(a, "resign", { id: live.id, version: 1 });
assert.equal((await lobby(a)).ratings.Blitz, 784);
for (const [seconds, inc] of [
  [30, 0],
  [60, 1],
  [120, 1],
  [180, 0],
  [300, 3],
  [300, 5],
  [600, 5],
  [1200, 0],
  [1800, 20],
  [2700, 45],
  [3600, 0],
  [5400, 30],
  [1050, 7],
  ...[1, 2, 3, 5, 7, 10, 14].map((d) => [d * day, 0]),
]) {
  const g = await act(a, "friend", { seconds, inc });
  assert.equal(g.seconds, seconds);
  await act(a, "cancel", { id: g.id });
  await db.exec(
    "update academy.games set stamp=now()-interval '5 minutes' where result='cancelled'",
  );
}
console.log(
  "PASS live and Daily coexistence, invitations, clock reset, flag, replay, permissions, ratings, presets and custom controls",
);
await db.close();
