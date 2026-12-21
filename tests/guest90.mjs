import {PGlite} from "@electric-sql/pglite";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";

const games=JSON.parse(readFileSync("assets/practice90.json","utf8"));
assert.equal(games.length,366);
const unique=new Set();
let count=0;
for(const game of games){
  const {line,w,b}=game;
  assert(w>=400&&b>=400&&w<=3000&&b<=3000);
  assert.deepEqual(Object.keys(game).sort(),["b","clock","kind","line","result","w"]);
  const c=new Chess();
  for(const move of line.split(" ")){c.move(move,{strict:true});count++;}
  unique.add(String(line));
}
assert.equal(unique.size,games.length);
console.log("PASS distinct anonymous games and valid moves",games.length,count);

const db=new PGlite();
const sql=name=>readFileSync("supabase/migrations/"+name+".sql","utf8");
const fixture=readFileSync("tests/clocks.mjs","utf8").split("await db.exec(\x60")[1].split("\x60);")[0];
await db.exec(fixture);
await db.exec("alter table academy.players add column created_at timestamptz default now(); create function auth.uid() returns uuid language sql as 'select null::uuid';");
const live=sql("202612190002_live_admin");
await db.exec(live.split("create function public.academy_admin_summary")[0]);
await db.exec(live.slice(live.indexOf("create function public.academy_watch")).split("to anon,authenticated;")[0]+"to anon,authenticated;");
for(const migration of ["202612190003_players","202612190005_rush","202612190006_phases"])await db.exec(sql(migration));
await db.exec("revoke execute on all functions in schema public from anon,public;");
const grant=sql("20261221180000_guest_public_views");
await db.exec(grant);
await db.exec(grant);
await db.exec("set role anon");
for(const call of ["academy_flags(array['One'])","academy_watch()","academy_players()","rush_board('3:mixed','day')"])
  assert((await db.query("select public."+call+" v")).rows[0].v);
for(const query of ["select public.rush_play('start','3')","update academy.rush_runs set score=100",
 "select * from academy.players","select * from academy.games","select public.academy_region('US')"])
  await assert.rejects(db.exec(query),/permission/);
assert.equal((await db.query("select count(*)::int n from pg_proc where pronamespace='public'::regnamespace and has_function_privilege('anon',oid,'execute')")).rows[0].n,4);
console.log("PASS guest migration can run twice, public reads pass and direct data access and ranked writes remain blocked");
await db.close();
