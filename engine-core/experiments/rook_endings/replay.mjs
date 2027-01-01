// Replay the 40 conversion exercises independently with GM Academy's chess.js.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

// Fresh trials reuse the same 20 archived starting positions and evaluations.
const recorded = name => readFileSync(new URL('./restricted/' + name, import.meta.url), 'utf8');
const read = name => process.argv[3] ? readFileSync(resolve(process.argv[3], name), 'utf8') : recorded(name);
const [header, ...pairs] = read('endgames.jsonl').trim().split('\n').map(row => JSON.parse(row));
const totals = pairs.pop();
const games = read('endgames.pgn').trim().split(/\n\s*\n(?=\[Event )/g);
const estimates = JSON.parse(recorded('starts.json')).starts;
assert.equal(games.length, 40);
assert.equal(pairs.length, 20);
assert.equal(estimates.length, 20);
assert.equal(header.ms, 50);
assert.equal(header.full_reference, true);
assert.equal(totals.complete, true);

const directory = process.argv[2];
const wasm = await import(pathToFileURL(resolve(directory, 'gma_engine.js')));
await wasm.default({module_or_path: readFileSync(resolve(directory, 'gma_engine_bg.wasm'))});
assert(wasm.nnue_loaded());

let n = 0, plies = 0, wins = 0, draws = 0, losses = 0;
const conversions = [];
const check = board => assert.equal(wasm.perft_bench(board.fen(), 1), BigInt(board.moves().length));
for (const [i, pair] of pairs.entries()) {
  const start = estimates[i];
  assert.equal(start.fen, pair.start.fen);
  assert.equal(start.diagram, i + 1);
  assert.equal(pair.index, i);
  assert.deepEqual(pair.games.map(g => g.white), [i % 2, 1 - i % 2]);
  for (const game of pair.games) {
    const parsed = new Chess();
    parsed.loadPgn(games[n++]);
    const h = parsed.getHeaders();
    assert.equal(h.FEN, start.fen);
    assert.equal(h.SetUp, '1');
    assert.equal(h.ReferenceSkill, '20');
    assert.equal(h.ReferenceLimitStrength, 'false');
    assert.equal(h.ReferenceThreads, '1');
    assert.equal(h.Ponder, 'false');
    assert.equal(h.MoveTimeMs, '50');
    for (const [side, tag] of ['White', 'Black'].entries()) {
      const j = side ^ game.white;
      assert.equal(h[tag], pair.engines[j] + ' (' + header.engine_sha256[j].slice(0, 12) + ')');
    }
    const moves = game.moves.split(' ');
    assert.deepEqual(parsed.history({verbose: true}).map(m => m.lan), moves);
    const b = new Chess(start.fen);
    for (const move of moves) {
      assert(!b.isGameOver());
      check(b);
      b.move(move);
      plies++;
    }
    check(b);
    assert.equal(b.fen(), parsed.fen());
    if (b.isCheckmate()) {
      assert.equal(game.termination, 'CHECKMATE');
      assert.equal(h.Result, b.turn() === 'w' ? '0-1' : '1-0');
      const won = (b.turn() === 'b') === (game.white === 0);
      assert.equal(game.score, Number(won));
      if (won) {
        wins++;
        const sign = game.white === 0 ? 1 : -1;
        conversions.push({game: n, diagram: i + 1, color: sign === 1 ? 'white' : 'black',
          startCp: start.cp_white === null ? null : start.cp_white * sign,
          startMate: start.mate_white === null ? null : start.mate_white * sign});
      } else losses++;
    } else {
      assert(b.isDraw());
      assert.equal(h.Result, '1/2-1/2');
      assert.equal(game.score, 0.5);
      draws++;
    }
  }
}
assert.equal(n, games.length);
assert.deepEqual([wins, draws, losses], [totals.wins, totals.draws, totals.losses]);
console.log(JSON.stringify({wins, draws, losses, plies, wasm_counts: plies + n, conversions}, null, 2));
