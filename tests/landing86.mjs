import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {Chess} from "../assets/chess.mjs";

const script=readFileSync("landing86.js","utf8");
const positions=JSON.parse(script.split("const diagrams=")[1].split(";")[0]);
const game=new Chess();
for(const san of ["e4","e5","Qh5","Nc6","Bc4"]) game.move(san,{strict:true});
const at=(game,n)=>assert.equal(game.fen().split(" ")[0],positions[n]);
at(game,0);
const replay=new Chess(game.fen());
game.move("Nf6");at(game,1);
const targets=JSON.parse(script.split("const mateTargets=")[1].split(";")[0]);
assert.deepEqual(Object.entries(targets).flatMap(([from,list])=>list.split(" ").map(to=>from+to)).sort(),
  game.moves({verbose:true}).map(move=>move.lan).sort());
assert(game.moves().includes("Qxf7#"));
assert.equal(game.fen(),positions[1]+' w KQkq - 4 4');
game.move("Qxf7#");at(game,2);
assert(game.isCheckmate());
assert.equal(game.fen(),positions[2]+' b KQkq - 0 4');
replay.move("Qe7");at(replay,3);
assert(!replay.moves().some(m=>m.endsWith("#")));
const exchange=new Chess(replay.fen());
exchange.move("Qxf7+");exchange.move("Qxf7");
assert(!exchange.inCheck());
replay.move("c3");replay.move("Na5");at(replay,4);
assert(replay.isAttacked("c4","b"));
console.log("PASS all five preview diagrams, forced mate, queen recapture and counterattack");
const clip=JSON.parse(script.split('const moves90=')[1].split(';')[0]);
const autoplay=new Chess();
for(const [move,caption] of clip){
  const played=autoplay.move(move);
  assert(caption.endsWith(played.san));
}
assert(autoplay.isCheckmate());
const openings=readFileSync("openings.js","utf8").split('const lessons = ')[1].split('].map')[0]+']';
const repertoire=JSON.parse(openings.replace(/,\s*]/g,']'));
const pairs=JSON.parse(script.split('const suggestions90=')[1].split(';')[0]);
assert.equal(pairs.length,8);
for(const [id,name,pgn,fen,last] of pairs){
  const game=new Chess();
  game.loadPgn(pgn);
  const line=game.history({verbose:true}).map(m=>m.lan);
  assert(repertoire[id][2].startsWith(line.join(' ')),name);
  assert.equal(last,line.at(-1));
  assert.equal(fen,game.fen().split(' ')[0]);
}
console.log('PASS mate replay and eight opening previews checked against lessons');
