// Verify the recorded UCI games with chess.js and the freshly built WASM module.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').trim();
const json = name => JSON.parse(read(name + '.json'));
const games = name => read(name + '.pgn').split(/\n\s*\n(?=\[Event )/).map(record => {
  const board = new Chess();
  board.loadPgn(record);
  return board;
});
const moves = b => b.history({verbose:true}).map(m => m.lan);
const dir = process.argv[2];
const wasm = await import(pathToFileURL(resolve(dir, 'gma_engine.js')));
await wasm.default({module_or_path:readFileSync(resolve(dir, 'gma_engine_bg.wasm'))});
assert(wasm.nnue_loaded());

const archive = json('archive');
const parent = json('../minor_endings/line');
assert.equal(archive.sha256[0], parent.sha256[1]);
assert.equal(archive.sha256[2], parent.sha256[2]);
assert.notEqual(archive.sha256[0], archive.sha256[1]);
assert.deepEqual(archive.reference, parent.settings);
for (const n of [10000,20000]) {
  const result = json(n);
  assert.deepEqual(result.sha256, archive.sha256.slice(0,2));
  assert.equal(result.nodes, n);
  assert.equal(result.other.signatures_changed, 0);
  assert.equal(result.other.count + result.targeted.count, 1279);
}

const priorGames = games('../minor_endings/line').map(moves);
const defense = '8/7p/8/2BK4/8/1k5P/3R1PP1/q7 w - - 0 47';
const changes = [];
for (const [name, rows] of Object.entries(archive.groups)) {
  for (const [i,row] of rows.entries()) {
    if (row.fen === defense || row.prior.move !== row.trial.move) {
      changes.push([[name,i],20000]);
    }
  }
}
const first = [[[6,90],20000],[[6,48],20000]];
const plans = {
  line: [...first, [[6,90],10000], [[6,90],50000], [[2,94],20000]],
  repeat: first,
  changes,
  normal: [[null,150]],
};
let count = 0, plies = 0, checked = 0;
for (const [name,pairs] of Object.entries(plans)) {
  const timed = name === 'normal';
  const report = json(name), records = games(name);
  assert.deepEqual(report.sha256, timed ? archive.sha256.slice(1) : archive.sha256);
  assert.deepEqual(report.settings, archive.reference);
  assert.equal(records.length, pairs.length*2);
  assert.equal(report.games.length, records.length);
  for (const [i,g] of report.games.entries()) {
    const [source, budget] = pairs[Math.floor(i/2)];
    const game = records[i], tags = game.getHeaders();
    const version = timed || i%2 ? 'trial' : 'prior';
    assert.equal(tags[g.white ? 'Black' : 'White'], 'Crownforge ' + version);
    assert.equal(tags[g.white ? 'White' : 'Black'], 'Stockfish 19');
    assert.equal(Number(tags[timed ? 'MillisecondsPerMove' : 'NodesPerMove']), budget);
    const b = new Chess();
    const past = [];
    let prefix = [];
    if (timed) {
      assert.equal(g.white, i);
    } else {
      assert.deepEqual(g.source, source);
      assert.equal(g.budget, budget);
      assert.equal(g.version, version);
      const [index, n] = source;
      if (name === 'changes') {
        const row = archive.groups[index][n];
        prefix = row.moves.split(' ');
        assert.equal(g.first, row[version].san);
        assert.equal(g.fen, row.fen);
      } else {
        prefix = priorGames[index-1].slice(0,n);
      }
      if (name === 'repeat') {
        const line = json('line').games[i];
        assert.equal(g.moves, line.moves);
        assert.equal(g.score, line.score);
        assert.equal(g.termination, line.termination);
      }
    }
    assert.equal(Number(tags.ReplayedPlies), prefix.length);
    const steps = g.moves.split(' ');
    assert.equal(steps.length, g.search.length);
    assert.deepEqual(moves(game), [...prefix, ...steps]);
    for (const token of prefix) {
      past.push(b.fen());
      b.move(token);
    }
    if (!timed) {
      assert.equal(b.fen(), g.fen);
      assert.equal(b.turn(), g.white ? 'b' : 'w');
      if (version === 'trial') {
        const half = Number(g.fen.split(' ')[4]);
        const result = wasm.search_worker(b.fen(), half ? past.slice(-half) : [], 64,
          10000, budget, 0, false, '', undefined, false, 0);
        assert.equal(result.bestMove, steps[0]);
        assert.deepEqual([result.nodes,result.depth], g.search[0]);
        checked++;
      }
    }
    for (const [j,token] of steps.entries()) {
      assert(!b.isGameOver());
      assert.equal(wasm.perft_bench(b.fen(),1), BigInt(b.moves().length));
      const move = b.move(token);
      if (j === 0 && g.first) assert.equal(move.san, g.first);
      plies++;
    }
    assert.equal(game.fen(), b.fen());
    assert.equal(tags.Termination, g.termination);
    if (b.isCheckmate()) {
      assert.equal(g.termination, 'CHECKMATE');
      assert.equal(tags.Result, b.turn() === 'b' ? '1-0' : '0-1');
      assert.equal(g.score, Number(b.turn() !== (g.white ? 'b' : 'w')));
    } else {
      assert(b.isDraw());
      if (g.termination === 'THREEFOLD_REPETITION') assert(b.isThreefoldRepetition());
      if (g.termination === 'FIFTY_MOVES') assert(Number(b.fen().split(' ')[4]) >= 100);
      if (g.termination === 'INSUFFICIENT_MATERIAL') assert(b.isInsufficientMaterial());
      assert.equal(tags.Result, '1/2-1/2');
      assert.equal(g.score, 0.5);
    }
    count++;
  }
  console.log(name, records.length, 'games verified');
}
console.log(count, 'games,', plies, 'engine plies,', checked, 'trial searches matched');
