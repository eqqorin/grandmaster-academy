import {Chess} from "../assets/chess.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const games=readFileSync(new URL("timeout.ndjson",import.meta.url),"utf8").trim().split("\n").map(line=>JSON.parse(line));
assert.deepEqual(games.map(x=>x.side),["b","w"]);
for(const {side,seq,fen} of games){
  const board=new Chess();
  for(const move of seq){
    assert(!board.isGameOver());
    board.move(move);
  }
  assert.equal(board.fen(),fen);
  assert.notEqual(board.turn(),side);
  assert(!board.isGameOver());
  assert.deepEqual(board.board().flat().filter(p=>p?.color===side).map(p=>p.type),["k"]);
  console.log("PASS",side,"bare king after",seq.length,"plies");
}
