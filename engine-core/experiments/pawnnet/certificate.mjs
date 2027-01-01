// Independent verifier. No engines or evaluations required.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Chess} from '../../../assets/chess.mjs';

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const proof = JSON.parse(read('proof.json'));
const pgn = read('pawnnet-external.pgn').trim().split(/\n\s*\n(?=\[Event )/g);
const record = pgn.filter(g => g.includes('[Round "143"]') && g.includes('[White "gma-engine-'));
assert.equal(record.length, 1);
const game = new Chess();
game.loadPgn(record[0]);
const b = new Chess();
for (const move of game.history().slice(0, 62)) b.move(move);
assert.equal(b.fen(), JSON.parse(read('escape.json'))[0].case.fen);
const count = {Kc1: {}, Kc3: {}};
function walk(tree, plies, first) {
  const keys = Object.keys(tree);
  if (b.isCheckmate()) {
    assert.equal(b.turn(), 'w');
    assert.equal(keys.length, 0);
    assert.equal(plies % 2, 0);
    const moves = plies / 2;
    assert(moves <= (first === 'Kc1' ? 3 : 5));
    count[first][moves] = (count[first][moves] ?? 0) + 1;
    return;
  }
  assert(!b.isGameOver());
  if (b.turn() === 'w') assert.deepEqual(keys.sort(), b.moves().sort());
  else assert.equal(keys.length, 1);
  for (const san of keys) {
    assert.equal(b.move(san, {strict: true}).san, san);
    walk(tree[san], plies + 1, first || san);
    b.undo();
  }
}
walk(proof, 0, null);
console.log(JSON.stringify(count, null, 2));
