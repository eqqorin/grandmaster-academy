// Verify a forced mating strategy with ordinary legal moves and no engine.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../../../assets/chess.mjs';

const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const proof=JSON.parse(read('strategy.json'));
const board=new Chess();
if (process.argv[2]==='--game') {
  const pgn=read('incursion-external.pgn').trim().split(/\n\s*\n(?=\[Event )/g);
  const selected=pgn.filter(game=>game.includes('[Round "45"]') && game.includes('[White "gma-engine-'));
  assert.equal(selected.length,1);
  const played=new Chess();
  played.loadPgn(selected[0]);
  for(const m of played.history().slice(0,114)) board.move(m);
} else {
  assert(!process.argv[2] || process.argv[2]==='--diagram');
  board.load(proof.fen);
}
assert.equal(board.fen(),proof.fen);
assert(!board.isGameOver());
const used=new Set();
function play(move,fn) {
  const fen=board.fen();
  board.move(move);
  try { return fn(); }
  finally { board.undo(); assert.equal(board.fen(),fen); }
}
function force(left) {
  assert(left>0 && board.turn()==='b' && !board.isGameOver());
  const key=board.fen().split(' ').slice(0,4).join(' ');
  const answer=proof.choices[key];
  assert(answer);
  used.add(key);
  const m=board.moves({verbose:true}).find(r=>r.lan===answer);
  assert(m);
  return play(m.san,()=>{
    if(board.isCheckmate())return [1,1];
    assert(!board.isGameOver());
    const moves=board.moves();
    assert(moves.length>0);
    let paths=0,depth=0;
    for(const reply of moves) {
      const [n,d]=play(reply,()=>force(left-1));
      paths+=n;
      depth=Math.max(depth,d);
    }
    return [paths,depth+1];
  });
}
const results={};
for(const m of board.moves()){
  const [paths,depth]=play(m,()=>force(6));
  results[m]={paths,mateWithin:depth};
}
assert.equal(used.size,Object.keys(proof.choices).length);
assert.equal(Object.keys(results).length,8);
console.log(JSON.stringify({positions:used.size,results},null,2));
