import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createInterface } from "node:readline";
const db = new PGlite();
const uuid = () => crypto.randomUUID();
const a = process.argv.includes("--browser") ? "u:" + uuid() : "g:" + "a".repeat(64),
  b = "u:" + uuid(),
  admin = "u:" + uuid(),
  stranger = "g:" + "e".repeat(64);
const id = uuid(),
  rematch = uuid(),
  net = "c".repeat(64);
await db.exec(`create schema academy;create schema auth;
 create role service_role;create role anon;create role authenticated;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
 create table academy.dashboard_admins(user_id uuid primary key);
 create table academy.games(id uuid primary key,w text,b text,result text,stamp timestamptz default now());
 insert into auth.users values('${b.slice(2)}',now()),('${admin.slice(2)}',now());
 insert into academy.dashboard_admins values('${admin.slice(2)}');
 insert into academy.games(id,w,b) values('${id}','${a}','${b}'),('${rematch}','${b}','${a}');`);
for (const file of ["202610010004_guest_limits", "202612190009_contact"]) {
  await db.exec(readFileSync("supabase/migrations/" + file + ".sql", "utf8"));
}
// Reproduce the schema move in the community migration in this isolated fixture.
await db.exec("alter function public.academy_contact(text,text,text,jsonb) set schema academy");
await db.exec(readFileSync("supabase/migrations/20261224020000_feedback_history.sql","utf8"));
await db.exec("alter function academy.academy_contact(text,text,text,jsonb) set schema public");
const contact = async (actor, task, payload = {}) =>
  (
    await db.query("select public.academy_contact($1,$2,$3,$4) as result", [
      actor,
      net,
      task,
      payload,
    ])
  ).rows[0].result;
if (process.argv.includes("--browser")) {
  await db.exec(`insert into auth.users values('${a.slice(2)}',now());`);
  console.log(JSON.stringify({ id, rematch }));
  for await (const line of createInterface({ input: process.stdin })) {
    const { who, task, ...payload } = JSON.parse(line);
    try {
      console.log(
        JSON.stringify(
          await contact([a, b, admin, stranger][who], task, payload),
        ),
      );
    } catch (e) {
      console.log(JSON.stringify({ error: e.message }));
    }
  }
  await db.close();
  process.exit(0);
}
const chat = (actor, op, rest = {}) =>
  contact(actor, "chat_" + op, { id, ...rest });
for (const role of ["anon", "authenticated"]) {
  await db.exec("set role " + role);
  await assert.rejects(chat(a, "read"), /permission denied/);
  await assert.rejects(
    db.exec("select * from academy.tickets"),
    /permission denied/,
  );
  await db.exec("reset role");
}
await db.exec("set role service_role");
for (const op of ["read", "ask", "close", "accept", "send", "report"])
  await assert.rejects(chat(stranger, op), /Access denied/);
assert.equal((await chat(a, "read")).state, "off");
assert.equal((await chat(a, "ask")).state, "pending");
assert.equal((await chat(b, "read")).state, "invited");
await assert.rejects(chat(a, "accept"), /Chat unavailable/);
const msg = { nonce: uuid(), body: "<img onerror=test> text" };
await assert.rejects(chat(b, "send", msg), /Chat unavailable/);
assert.equal((await chat(b, "accept")).state, "open");
await assert.rejects(
  chat(a, "send", { ...msg, body: "a".repeat(281) }),
  /Invalid message/,
);
assert.equal((await chat(a, "send", msg)).items[0].mine, true);
assert.equal((await chat(a, "send", msg)).items.length, 1);
assert.equal((await chat(b, "read")).items[0].mine, false);
await assert.rejects(chat(a, "report", msg), /Chat unavailable/);
assert.equal(
  (await chat(b, "report", { ...msg, body: "fake quote" })).state,
  "closed",
);
assert.equal((await chat(a, "ask")).state, "closed");
assert.deepEqual((await chat(a, "read")).items, []);
assert.equal((await chat(a, "read", { id: rematch })).state, "off");
await chat(a, "ask", { id: rematch });
assert.equal((await chat(b, "close", { id: rematch })).state, "closed");
assert.equal((await chat(a, "accept", { id: rematch })).state, "closed");
await assert.rejects(contact(a, "inbox"), /Access denied/);
await assert.rejects(contact(b, "resolve", { id: uuid() }), /Access denied/);
assert.equal((await contact(admin, "inbox")).items[0].body, msg.body);
// Use a different match and sender to exercise the full message budget and end-of-game rules.
const other = uuid(),
  waiting = uuid();
await db.exec(`reset role;
insert into academy.games(id,w,b) values('${other}','${a}','${b}'),('${waiting}','${a}',null);
set role service_role`);
await assert.rejects(chat(a, "ask", { id: waiting }), /Access denied/);
await chat(b, "ask", { id: other });
await chat(a, "accept", { id: other });
const line = { id: other, body: "good game", nonce: uuid() };
await chat(b, "send", line);
for (let i = 1; i < 15; i++) await chat(b, "send", { ...line, nonce: uuid() });
await assert.rejects(
  chat(b, "send", { ...line, nonce: uuid() }),
  /Please try again later/,
);
assert.equal((await chat(b, "send", line)).items.length, 15);
await db.exec(
  `reset role; update academy.games set result='1-0' where id='${other}'; set role service_role`,
);
assert.equal((await chat(a, "read", { id: other })).state, "ended");
await assert.rejects(
  chat(a, "send", { ...line, nonce: uuid() }),
  /Chat unavailable/,
);
await db.exec(`reset role; update academy.chat_lines set sent=now()-interval '25 hours';
update academy.games set stamp=now()-interval '25 hours' where id='${other}'; set role service_role`);
assert.equal((await chat(a, "read", { id: other })).state, "closed");
const ticket = { topic: "bug", body: "My board was frozen.", nonce: uuid() };
const receipt = await contact(a, "submit", ticket);
assert.equal((await contact(a, "submit", ticket)).id, receipt.id);
assert.equal((await contact(a, "my_tickets")).items.length, 1);
assert.equal((await contact(stranger, "my_tickets")).items.length, 0);
await contact(admin, "resolve", {
  id: receipt.id,
  body: "Fixed in the latest update.",
});
assert.equal(
  (await contact(a, "my_tickets")).items[0].reply,
  "Fixed in the latest update.",
);
for (let i = 0; i < 4; i++)
  await contact(a, "submit", { ...ticket, nonce: uuid() });
await assert.rejects(
  contact(a, "submit", { ...ticket, nonce: uuid() }),
  /Please try again later/,
);
await db.exec(
  "reset role;update academy.tickets set created=now()-interval '91 days',resolved=null;select academy.clean_contact()",
);
assert.equal((await contact(a, "my_tickets")).items.length, 0);
assert.equal(
  (await db.query("select * from academy.chat_lines")).rows.length,
  0,
);
assert.equal(
  (await db.query("select * from academy.chat_rooms where game=$1", [other]))
    .rows.length,
  0,
);
const history = async (actor,topic,id) => (await db.query(
  "select public.academy_contact($1,$2,'inbox',$3) as result",
  [actor,net,{topic,id}])).rows[0].result;
await db.exec(`insert into academy.tickets(owner_key,nonce,topic,body,resolved,reply)
  select 'test',gen_random_uuid(),'help','message',now(),'answered' from generate_series(1,41);
  insert into academy.tickets(owner_key,nonce,topic,body) values('test',gen_random_uuid(),'bug','open')`);
await assert.rejects(history(b,"all"), /Access denied/);
assert.equal((await history(admin)).items.length,1);
assert.equal((await history(admin,"open")).items.length,1);
const first=await history(admin,"resolved");
assert.equal(first.items.length,40);
assert.equal(first.more,true);
assert.ok(first.items.every(t=>t.resolved && t.reply==="answered" && !("owner_key" in t)));
const next=await history(admin,"resolved",first.items.at(-1).id);
assert.equal(next.more,false);
assert.equal(new Set([...first.items,...next.items].map(t=>t.id)).size,41);
assert.equal((await history(admin,"all")).items.filter(t=>!t.resolved).length,1);
await db.close();
console.log(
  "PASS chat consent, privacy, replay, rematch, reports, support, admin rights, rate limits and cleanup",
);
