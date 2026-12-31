// Verify a claimed short mate by enumerating every legal defense.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../../../assets/chess.mjs';

const item = JSON.parse(readFileSync(new URL('choices.json',import.meta.url))).positions['0C79A'];
const b = new Chess(item.fen);
assert.equal(item.answer, 'Kd6');
assert(b.history().length === 0 && !b.isGameOver());
function proof(plies) {
  if (b.isCheckmate()) return b.turn()==='b' ? '#' : null;
  if (!plies || b.isDraw()) return null;
  const attacking = b.turn()==='w';
  const replies = {};
  const moves = b.moves();
  for(const m of moves) {
    if(plies===1 && !m.endsWith('#')) continue;
    b.move(m);
    const child = proof(plies-1);
    b.undo();
    if(attacking && child) return {[m]:child};
    if(!attacking && !child) return null;
    if(!attacking) replies[m]=child;
  }
  return attacking ? null : replies;
}
const mates = {};
for(const m of b.moves()) {
  b.move(m);
  const line=proof(4);
  b.undo();
  if(line) mates[m]=line;
}
assert.equal(b.fen(),item.fen);
assert(mates[item.answer]);
assert.equal(proof(3),null);
console.log(JSON.stringify({fen:item.fen,keys:Object.keys(mates),mates},null,2));
