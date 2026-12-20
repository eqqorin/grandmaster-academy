import {Chess} from "../assets/chess.mjs";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const ids=JSON.parse(readFileSync("insights85.js","utf8").match(/const safetyIds=(\[.*\]);/)[1]);
const puzzles=JSON.parse(readFileSync("assets/problems.json","utf8"));
assert.ok(ids.length>=8);
assert.equal(new Set(ids).size,ids.length);
for(const id of ids){
  const [,fen,line]=puzzles.find(row=>row[0]===id);
  const g=new Chess(fen),from=line[0].slice(0,2);
  assert.ok("qrnb".includes(g.get(from).type));
  assert.ok(g.isAttacked(from,g.turn()==="w"?"b":"w")&&!g.isAttacked(from,g.turn()));
  const move=g.move(line[0]);
  assert.ok(!g.isAttacked(move.to,g.turn())&&!g.isCheckmate());
  for(const m of line.slice(1))assert.ok(g.move(m));
}
console.log("PASS",ids.length,"verified piece safety exercises");
