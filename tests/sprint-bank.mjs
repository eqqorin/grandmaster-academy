import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";
const sql=readFileSync(process.argv[2],"utf8");
const rows=[...sql.matchAll(/\('([^']+)','([a-h][1-8][a-h][1-8])'\)/g)];
assert(rows.length>=5);
assert.equal(new Set(rows.map(r=>r[1])).size,rows.length);
for(const [,fen,answer] of rows){
 const chess=new Chess(fen);
 assert(!chess.isCheck()&&!chess.isGameOver());
 const other=chess.board().flat().find(p=>p?.type==="k"&&p.color!==chess.turn());
 assert(!chess.isAttacked(other.square,chess.turn()));
 const mates=chess.moves({verbose:true}).filter(m=>m.san.endsWith("#"));
 assert.equal(mates.length,1);
 assert.equal(mates[0].lan,answer);
 chess.move(answer);assert(chess.isCheckmate());
}
console.log("PASS",rows.length,"distinct one-solution boards");
