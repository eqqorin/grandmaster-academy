import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../assets/chess.mjs";
import { command } from "../supabase/functions/academy-public/rules.js";
import {pgcrypto} from "@electric-sql/pglite/contrib/pgcrypto";
import {importSeat, openUpdate} from "../live-stream.js";
const db = new PGlite({extensions:{pgcrypto}});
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
await db.exec(`
create schema extensions;
create extension pgcrypto schema extensions;
create schema realtime;
create table realtime.sent(msg jsonb, event text, topic text);
create function realtime.send(msg jsonb,event text,topic text,priv boolean)
returns void language sql as $$insert into realtime.sent values(msg,event,topic)$$;
create table academy.test_budget(n int);
insert into academy.test_budget values(0);
create function public.guest_budget(text,text,boolean) returns boolean language plpgsql security definer as $$
begin update academy.test_budget set n=n+1; return $1 <> 'limited'; end$$;
`);
await db.exec(readFileSync("supabase/migrations/202612200001_blitz.sql","utf8"));
const query = async (sql,params=[]) => (await db.query(sql, params)).rows[0]?.x;
const rpc = (actor,op,args)=>query("select public.academy_play($1,$2,$3) x",[actor,op,args]);
const run = (who, fields)=> command(Chess,rpc,who,fields);
const read = (who,id,key="ok")=>query("select public.academy_live_read($1,$2,$3,'valid') x",[who,id,key]);
const latest=()=>query("select msg x from realtime.sent order by (msg->>'v')::int desc limit 1");
for(const role of ['anon','authenticated','service_role']){
  assert.equal(await query("select has_table_privilege($1,'academy.stream_root','select') x",[role]),false);
  for(const func of ['academy.stream_keys(uuid,text)','academy.stream_packet(academy.games)','public.academy_live_read(text,uuid,text,text)','public.academy_play(text,text,jsonb)'])
    assert.equal(await query("select has_function_privilege($1,$2,'execute') x",[role,func]), role==='service_role' && func.startsWith("public."));
}
const id=(await run(a,{op:'friend',seconds:180,inc:2})).id;
const original=await run(b,{op:'join',id});
const white=original.side==='w'?b:a, black=white===a?b:a;
if(process.argv.includes("--browser")){
  const {createInterface}=await import('node:readline');
  console.log(JSON.stringify({id,version:original.version}));
  for await(const raw of createInterface({input:process.stdin})){
    const {side,...input}=JSON.parse(raw);
    const who = side==="w"?white:black;
    try {
      if(input.op==="lobby") console.log(JSON.stringify({active:id}));
      else if(input.op==="read")console.log(JSON.stringify(await read(who,id)));
      else {
        const data = await run(who,input);
        console.log(JSON.stringify({data,packet:await latest()}));
      }
    } catch(e){console.log(JSON.stringify({error:e.message}))}
  }
  await db.close();
  process.exit(0);
}
let w=await read(white,id), other=await read(black,id);
assert(w.stream73 && other.stream73);
assert.notEqual(w.stream73.enc,other.stream73.enc);
assert(!original.stream73);
assert.equal((await read('g:'+'c'.repeat(64),id)).denied,true);
assert.equal((await read(white,id,'limited')).limited,true);
assert.equal(await query('select n x from academy.test_budget'),4);
console.log('PASS issuer and reader permissions, wrong player, separate seats and budget');
let wk=await importSeat(w.stream73),bk=await importSeat(other.stream73);
for (const [i,move] of ['e2e4','e7e5','g1f3','b8c6','f1c4','g8f6','e1g1'].entries()) {
  const version = w.version, actor = i%2 ? black : white;
  const sent = await run(actor,{op:'move',id,move,version});
  const packet=await latest();
  assert.deepEqual(Object.keys(packet).sort(),['b','v','w']);
  assert.equal(packet.v,sent.version);
  assert(!JSON.stringify(packet).includes(id));
  assert.equal(await openUpdate(wk,{...packet,w:packet.b},w),null);
  assert.equal(await openUpdate(bk,packet,w),null);
  assert.equal(await openUpdate(wk,{...packet,w:'x'},w),null);
  const altered=packet.w.slice(0,-1)+(packet.w.endsWith("a")?"b":"a");
  assert.equal(await openUpdate(wk,{...packet,w:altered},w),null);
  assert.equal(await openUpdate(wk,packet,{...w,id:crypto.randomUUID()}),null);
  assert.equal(await openUpdate(wk,{...packet,v:packet.v+1},w),null);
  const prev=w;
  w=await openUpdate(wk,packet,w);
  other=await openUpdate(bk,packet,other);
  assert.equal(await openUpdate(wk,packet,w),null);
  for (const next of [w,other]) for(const prop of ['moves','version','white_ms','black_ms','result'])
    assert.deepEqual(next[prop],sent[prop],prop);
  await assert.rejects(run(actor,{op:'move',id,move,version}),/Stale/);
}
await run(white,{op:'offer',id,version:w.version});
const offer=await latest();
assert.equal((await openUpdate(wk,offer,w)).offer,'sent');
other=await openUpdate(bk,offer,other);
assert.equal(other.offer,'received');
await run(black,{op:'accept',id,version:other.version});
assert.equal((await openUpdate(bk,await latest(),other)).result,'1/2-1/2');
console.log('PASS both colors, clocks, increment, castling, offers and result. Rejects replay, tamper, wrong game, wrong key and gaps');
await db.close();
