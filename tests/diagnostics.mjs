import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../assets/chess.mjs';
import { initSync, explain_position as explain } from '../src/engine/wasm/gma_engine.js';
initSync({ module: readFileSync(new URL('../src/engine/wasm/gma_engine_bg.wasm', import.meta.url)) });

function replay(fen, line) {
  const chess = new Chess(fen);
  const san = [];
  for (const u of line) {
    if (chess.turn() === 'w' || !san.length)
      san.push(chess.moveNumber() + (chess.turn() === 'w' ? '.' : '...'));
    san.push(chess.move(u).san);
  }
  return san.join(' ');
}
test('canonical SAN for every ply of played, best and runner-up lines', () => {
  for (const [fen, move, san] of [
    ['rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 14','d8h4','Qh4#'],
    ['4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1','e5d6','exd6'],
    ['4k3/8/8/8/8/8/8/R3K2R w KQ - 0 9','e1c1','O-O-O'],
    ['7k/P7/8/8/8/8/8/4K3 w - - 0 3','a7a8r','a8=R+'],
    ['4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1','b1d2','Nbd2'],
    ['2q3k1/8/8/3N4/8/8/6PP/6K1 w - - 0 14','g2g3','g3']
  ]) {
    const d = explain(fen, move);
    assert.deepEqual(d, explain(fen, move));
    assert.equal(d.playedMoveSan, san);
    assert.equal(d.pvSan.played, replay(fen, d.playedPv));
    assert.equal(d.pvSan.best, replay(fen, d.pv));
    assert.equal(d.second.pvSan, replay(fen, d.second.pv));
    assert.notEqual(d.bestMove, d.second.pv[0]);
    assert.ok(d.evalBeforeCp >= d.second.scoreCp);
    assert.equal(d.evalAfterCp - d.evalBeforeCp, d.evalSwingCp);
  }
});
test('SEE compares legal captures against the better alternative, both colors', () => {
  for (const [fen, move, sq] of [
    ['3r2k1/8/8/8/8/8/8/Q6K w - - 0 1', 'a1d4', 'd4'],
    ['q6k/8/8/8/8/8/8/3R2K1 b - - 0 1', 'a8d5', 'd5']
  ]) {
    const d = explain(fen, move);
    assert.ok(d.newHangingSquares.includes(sq));
    assert.ok(d.evalSwingCp <= -200);
    const best = explain(fen,'');
    assert.deepEqual([best.kingSafetyDeltaCp,best.mobilityDeltaCp,best.pawnStructureDeltaCp,best.evalSwingCp],[0,0,0,0]);
  }
  assert.throws(()=>explain(new Chess().fen(),'a2a8'));
  assert.throws(()=>explain('bad','a2a4'));
});
