// Disposable PostgreSQL-compatible verification; no production credentials or data.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("Covering index migration is safe, idempotent, and enables selective lookup",async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create schema academy;
      create table academy.banners(player text);
      create table academy.challenge_progress(puzzle text);
      create table academy.cup_games(team text);
      create table academy.duel_runs113(player text);
      create table academy.fair_reports126(reporter text);
      create table academy.guests117(player text);
      create table academy.laurels(player text);
      create table academy.study141_review(study text,player text,primary key(study,player));
      create table academy.typing113(sender text,recipient text,primary key(sender,recipient));
      create table academy.welcome_messages111(recipient text primary key,sender text);
      insert into academy.study141_review select 'study-'||i, 'player-'||i from generate_series(1,10000) i;
      analyze academy.study141_review;`);
    const stmt="select * from academy.study141_review where player='player-9842'";
    const before=(await db.query(stmt)).rows;
    assert.equal(before.length,1);
    const migration=await readFile(new URL("../supabase/migrations/20261223021133_academy_covering_fk_indexes_149.sql",import.meta.url),"utf8");
    for(let i=0;i<2;i++) await db.exec("begin;\n"+migration+"\ncommit;");
    const indexes=await db.query(`select indexname from pg_indexes where schemaname='academy' and indexname like '%149' order by indexname`);
    assert.equal(indexes.rows.length,10);
    assert.deepEqual((await db.query(stmt)).rows,before);
    const plan=(await db.query("explain "+stmt)).rows.map(r=>r["QUERY PLAN"]).join("\n");
    assert.match(plan,/study141_review_player149/);
    const count=await db.query("select count(*)::int n from academy.study141_review");
    assert.equal(count.rows[0].n,10000);
    console.log("Verified ten covering indexes; existing rows unchanged; selective lookup uses the new study index.");
  }finally{await db.close()}
});
