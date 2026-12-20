import {PGlite} from "@electric-sql/pglite";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
const db=new PGlite();
const sql=filename=>readFileSync("supabase/migrations/"+filename,"utf8");
const fixture=readFileSync("tests/clocks.mjs","utf8").split("await db.exec(\x60")[1].split("\x60);")[0];
await db.exec(fixture);
await db.exec(`alter table academy.players add column created_at timestamptz default now();
 create table academy.player_regions(user_id uuid primary key,code text);
 insert into academy.player_regions select id,'US' from auth.users;
 insert into auth.users default values;
 insert into academy.players select 'u:'||id,'Two',900,now() from auth.users where 'u:'||id not in(select id from academy.players);`);
await db.exec(sql("202612190003_players.sql"));
await db.exec(sql("202612190007_clocks.sql"));
await db.exec(sql(readdirSync("supabase/migrations").find(n=>n.endsWith("_game_history_names_and_clocks.sql"))));
const [a,b]=(await db.query("select id from academy.players order by handle")).rows.map(r=>r.id);
const g="g:"+"3".repeat(64);
for(const row of [[a,b,'queue','1-0'],[b,g,'friend','0-1'],[a,g,'queue',null],[a,b,'friend','cancelled']]){
 await db.query("insert into academy.games(w,b,kind,result,seconds,inc,stamp) values($1,$2,$3,$4,180,2,'2026-12-20T06:11:00Z')",row);
}
async function history(actor) {
 return (await db.query("select public.academy_play($1,'lobby','{}') result",[actor])).rows[0].result.history;
}
const one=await history(a), two=await history(b), guest=await history(g);
assert.equal(one.length,1);assert.equal(two.length,2);assert.equal(guest.length,1);
assert.equal(one[0].opponent,"Two");assert.equal(guest[0].opponent,"Two");
assert.equal(two.find(r=>!r.white).opponentCode,"US");
assert.equal(two.find(r=>r.white).opponent,null);
assert.equal(guest[0].inc,2);assert.equal(one[0].seconds,180);
assert(!JSON.stringify(two).includes(g));
assert.equal((await history("g:"+"2".repeat(64))).length,0);
for (const role of ["anon","authenticated"]) {
 await db.exec("set role "+role);
 await assert.rejects(history(a),/permission denied/);
 const result=(await db.query("select public.academy_players('', 'Two') result")).rows[0].result;
 assert.equal(result.recent.length,1);assert.equal(result.recent[0].opponent,"One");
 assert.equal(Date.parse(result.recent[0].stamp),Date.parse("2026-12-20T06:11:00Z"));
 assert(!JSON.stringify(result).includes(one[0].id));
 await db.exec("reset role");
}
console.log("PASS participant history, guest privacy, public filtering, exact times and RPC permissions");
await db.close();
