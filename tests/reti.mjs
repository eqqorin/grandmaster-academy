import assert from 'node:assert/strict';
import { Chess } from '../assets/chess.mjs';
import { startAt, line, phase, lesson, result } from '../reti-line.js';
import { choosePracticeMove } from '../practice-bot139.js';
import { practiceSnapshot } from '../practice-history177.js';

for (const [ply, stage] of [[0,'Opening'],[18,'Middlegame'],[48,'Endgame']]) {
  for (const side of ['w','b']) {
    const g = startAt(ply + Number(side==='b'));
    assert.equal(g.turn(), side);
    assert.equal(phase(g),stage);
    while (lesson(g)) {
      const {san,idea} = lesson(g);
      assert.ok(idea);
      assert.equal(g.move(san).san,san);
    }
    assert.equal(g.history().length,line.length);
    assert.equal(g.fen(),startAt(line.length).fen());
  }
}
const deviation = startAt(3);
deviation.move('d4');
assert.equal(lesson(deviation),null);
deviation.undo();
assert.equal(lesson(deviation).san,'e6');
for (const g of [startAt(55),startAt(4)]) {
  const snapshot = practiceSnapshot(g.fen(),g.history({verbose:true}));
  const reply = choosePracticeMove(g.fen(),'guardian',()=>0.5,snapshot);
  assert.equal(g.move(reply).lan,reply);
}
const mate = new Chess('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1');
mate.move(choosePracticeMove(mate.fen(),'guardian'));
assert.equal(result(mate),'White wins by checkmate.');
const draw = new Chess();
for (const m of 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8'.split(' ')) draw.move(m);
assert.equal(result(draw),'Draw by repetition.');
assert.equal(result(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')),'Draw by stalemate.');
console.log('Réti checkpoints, lessons, free play, mate and draws passed.');
