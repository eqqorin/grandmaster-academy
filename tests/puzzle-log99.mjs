// node --test tests/puzzle-log99.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Attempt99,PuzzleArchive99,Survival99,nextMilestone99} from "../puzzle-log99.js";
import {positionKey} from "../puzzle-flow97.js";

const rows = JSON.parse(readFileSync(new URL("../assets/problems.json",import.meta.url)));
const store = () => {
  const data = new Map();
  return {getItem:k=>data.get(k), setItem:(k,v)=>data.set(k,v), data};
};
const entry = ([,fen,moves,rating,title]) => ({fen,moves,rating,title,mode:"Puzzle Lab"});

test("Archive is bounded, per-device and per-profile with one row per position", () => {
  const db = store(), archive = new PuzzleArchive99("alice",db);
  const distinct = [...new Map(rows.map(r=>[positionKey(r[1]),r])).values()].slice(0,55);
  distinct.forEach(row=>archive.record(entry(row),"skip"));
  assert.deepEqual(new PuzzleArchive99("alice",db).snapshot().entries.map(e=>e.fen),
    distinct.slice(-50).reverse().map(r=>r[1]));
  assert.deepEqual(new PuzzleArchive99("bob",db).snapshot().entries,[]);
  const p = entry(distinct.at(-1));
  archive.record(p,"miss","Qh5");
  archive.record({...p,fen:positionKey(p.fen)+" 2 5"},"miss","Kh2");
  assert.equal(archive.snapshot().entries[0].solved,false);
  archive.record({...p,retried:true},"solved");
  const saved = archive.snapshot();
  assert.equal(saved.entries[0].mistakes,2);
  assert.equal(saved.entries[0].lastMiss,"Kh2");
  assert.equal(saved.entries[0].solved,true);
  assert.equal(saved.total,0);
  assert.equal(saved.entries.length,50);
  db.setItem(archive.key,"{");
  assert.equal(archive.snapshot().entries.length,0);
});

test("Retry undoes misses and saves the actual alternate mate exactly once", () => {
  const p = {fen:"7k/5K2/8/6Q1/8/8/8/8 w - - 0 1",moves:["g5g7"]};
  const a = new Attempt99(p);
  assert.equal(a.play("g5g4").result,"miss");
  assert.equal(a.game.fen(),p.fen);
  const mate = a.game.moves({verbose:true}).find(m=>m.san.endsWith("#") && m.lan!==p.moves[0]);
  const result = a.play(mate);
  assert.equal(result.result,"solved");
  assert.deepEqual(result.moves,[mate.lan]);
  assert.equal(a.play(mate),undefined);
  assert.deepEqual(p.moves,["g5g7"]);
});

test("Survival streak is scored once per fresh puzzle and ends on the first miss", () => {
  const db = store(), archive = new PuzzleArchive99("guest",db);
  const blocked = new Survival99(rows,archive).pick();
  const run = new Survival99(rows,new PuzzleArchive99("guest",store()),blocked.fen);
  const seen = new Set([positionKey(blocked.fen)]);
  for (let i=0; i<11; i++) {
    const p = run.pick();
    assert.equal(seen.has(positionKey(p.fen)),false);
    seen.add(positionKey(p.fen));
    assert.equal(run.pick(),undefined);
    const attempt = new Attempt99(p);
    let result;
    for (const lan of p.moves.filter((_,index)=>index%2===0)) {
      result = attempt.play(lan);
      if (result.result === "continue") assert.equal(run.finish(result),undefined);
    }
    assert.equal(result.result,"solved");
    assert.deepEqual(result.moves,p.moves);
    run.finish(result);
    assert.equal(run.finish(result),undefined);
    assert.equal(run.streak,i+1);
  }
  const p = run.pick();
  run.finish({result:"miss",san:"Nc3"});
  assert.equal(run.pick(),undefined);
  assert.equal(run.finish({result:"solved",moves:p.moves}),undefined);
  run.archive.record({...p,retried:true},"solved","",100);
  assert.equal(run.archive.snapshot().total,11);
  assert.equal(run.archive.snapshot().best,11);
  const fresh = new Survival99(rows,run.archive);
  assert.equal(fresh.streak,0);
  assert.equal(seen.has(positionKey(fresh.pick().fen)),false);
  assert.deepEqual([0,5,10,25,50,100,150].map(nextMilestone99),[5,10,25,50,100,150,200]);
});
