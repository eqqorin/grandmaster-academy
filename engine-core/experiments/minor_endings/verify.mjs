// Check the actual game prefix, chosen moves, final results and the fresh WASM build.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').trim();
const directory = process.argv[2];
const wasm = await import(pathToFileURL(resolve(directory, 'gma_engine.js')));
await wasm.default({module_or_path: readFileSync(resolve(directory, 'gma_engine_bg.wasm'))});
assert(wasm.nnue_loaded());
const json = name => JSON.parse(read(name + '.json'));
const archive = json('archive');

assert.equal(archive.sha256[0],json('../defensive_continuations/line').sha256[1]);
assert.equal(archive.sha256[2],json('review').sha256);
for (const n of [10000, 20000]) {
  const report = json(n);
  assert.deepEqual(report.sha256, archive.sha256.slice(0,2));
  assert.equal(report.other.signatures_changed,0);
  assert.equal(report.other.count + report.minor_endings.count, 1279);
}
const moves = b => b.history({verbose:true}).map(m => m.lan);
const drawn = new Chess();
drawn.loadPgn(read('../defensive_continuations/line.pgn').split(/\n\s*\n(?=\[Event )/)[3]);
const changes = [];
for (const [group,rows] of Object.entries(archive.groups)) {
  for (const [i,row] of rows.entries()) {
    if (row.prior.move !== row.trial.move) changes.push([[group,i],20000]);
  }
}
const plans = {
  line: [[94,20000],[90,20000],[48,20000],[94,10000],[94,50000]],
  repeat: [[94,20000]],
  normal: [[0,150]],
  changes,
};
let plies = 0;
for (const [name, pairs] of Object.entries(plans)) {
  const timed = name === 'normal';
  const report = json(name);
  assert.deepEqual(report.sha256, timed ? archive.sha256.slice(1) : archive.sha256);
  assert.equal(report.games.length, pairs.length * 2);
  const records = read(name + '.pgn').split(/\n\s*\n(?=\[Event )/).filter(Boolean);
  assert.equal(records.length, report.games.length);
  for (const [i,g] of report.games.entries()) {
    const parsed = new Chess();
    parsed.loadPgn(records[i]);
    const tags = parsed.getHeaders();
    if (timed) {
      assert.equal(g.white, i);
      assert.equal(Number(tags.MillisecondsPerMove), 150);
    } else {
      assert.deepEqual([g.source,g.budget], pairs[Math.floor(i/2)]);
      assert.equal(g.version, i % 2 ? 'trial' : 'prior');
      assert.equal(Number(tags.NodesPerMove), g.budget);
    }
    const row = name === 'changes' ? archive.groups[g.source[0]][g.source[1]] : null;
    if (row) assert.equal(g.first, row[g.version].san);
    const prefix = timed ? [] : row ? row.moves.split(' ') : moves(drawn).slice(0,g.source);
    const b = new Chess();
    assert.equal(Number(tags.ReplayedPlies), prefix.length);
    assert.equal(tags[g.white ? 'Black' : 'White'], 'Crownforge ' + (timed ? 'trial' : g.version));
    assert.equal(tags[g.white ? 'White' : 'Black'], 'Stockfish 19');
    const tokens = g.moves.split(' ');
    assert.equal(tokens.length, g.search.length);
    assert.deepEqual(moves(parsed), [...prefix, ...tokens]);
    const history = [];
    for (const token of prefix) {
      history.push(b.fen());
      b.move(token);
    }
    if (!timed) assert.equal(b.fen(), g.fen);
    if (!timed) assert.equal(b.turn(), g.white ? 'b' : 'w');
    if (name === 'repeat' && i < 2) assert.equal(g.moves, json('line').games[i].moves);
    if (g.version === 'trial') {
      const half = Number(g.fen.split(' ')[4]);
      const past = half ? history.slice(-half) : [];
      const result = wasm.search_worker(b.fen(), past, 64, 10000, g.budget, 0, false, '', undefined, false, 0);
      assert.equal(result.bestMove, tokens[0]);
      assert.equal(result.depth, g.search[0][1]);
    }
    for (const [j,token] of tokens.entries()) {
      assert(!b.isGameOver());
      assert.equal(wasm.perft_bench(b.fen(), 1), BigInt(b.moves().length));
      const move = b.move(token);
      if (j === 0 && g.first) assert.equal(move.san, g.first);
      plies++;
    }
    if (g.termination === 'THREEFOLD_REPETITION') assert(b.isThreefoldRepetition());
    if (g.termination === 'FIFTY_MOVES') assert(Number(b.fen().split(' ')[4]) >= 100);
    assert.equal(b.fen(), parsed.fen());
    assert.equal(tags.Termination, g.termination);
    if (b.isCheckmate()) {
      assert.equal(tags.Result, b.turn() === 'b' ? '1-0' : '0-1');
      assert.equal(g.score, Number(b.turn() !== (g.white ? 'b' : 'w')));
    } else {
      assert(b.isDraw());
      assert.equal(tags.Result, '1/2-1/2');
      assert.equal(g.score, 0.5);
    }
  }
  console.log(name, records.length, 'games verified');
}
console.log(plies, 'engine plies verified');

const game = new Chess();
game.loadPgn(read('line.pgn').split(/\n\s*\n(?=\[Event )/)[1]);
assert.equal(game.history()[94],'Bd4');
assert.equal(game.history().at(-1),'Qa7#');
assert.equal(json('line').games[1].score,1);
