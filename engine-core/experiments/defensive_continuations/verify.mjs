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
const previous = json('../blockade/archive');
assert.deepEqual(archive.positions.map(x => x.fen), previous.positions.map(x => x.fen));
assert.equal(archive.sha256[0], previous.sha256[1]);
assert.equal(archive.sha256[2], json('diagnosis').sha256);
for (const name of ['10000','20000']) {
  assert.deepEqual(json(name).sha256, archive.sha256.slice(0, 2));
}
const source = new Chess();
source.loadPgn(read('../blockade/retry.pgn').split(/\n\s*\n(?=\[Event )/)[1]);
const moves = b => b.history({verbose:true}).map(m => m.lan);
const prior = moves(source);
const changes = archive.positions.flatMap((x,i) => x.prior === x.trial ? [] : [[i+1,20000]]);
let plies = 0;
const drawn = new Chess();
drawn.loadPgn(read('line.pgn').split(/\n\s*\n(?=\[Event )/)[3]);
const plans = {
  line: [[38,20000],[48,20000],[58,20000],[62,20000],[58,10000],[58,50000]],
  changes,
  alternative: [[49,20000]],
  repeat: [[48,20000],[48,10000],[48,50000]],
  advantage: [[54,20000],[54,10000],[54,50000],[54,100000]],
  earlier: [[48,100000],[38,100000]],
  normal: [[0,150]],
};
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
    let prefix = [];
    if (name === 'advantage') prefix = moves(drawn).slice(0,54);
    if (name === 'line' || name === 'repeat' || name === 'earlier') prefix = prior.slice(0,g.source);
    if (name === 'alternative') prefix = [...prior.slice(0,48), 'g2g3'];
    const b = name === 'changes' ? new Chess(archive.positions[g.source-1].fen) : new Chess();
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
    if (!timed && name !== 'alternative') assert.equal(b.turn(), g.white ? 'b' : 'w');
    if (name === 'repeat' && i < 2) assert.equal(g.moves, json('line').games[i+2].moves);
    if (g.version === 'trial' && name !== 'alternative') {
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
const attempts = json('advantage').games;
assert.equal(attempts[6].moves, attempts[7].moves);
assert.equal(attempts[7].score, 1);
assert.equal(attempts[7].termination, 'CHECKMATE');
assert.equal(attempts[7].moves.split(' ').length, 83);
const end = new Chess();
end.loadPgn(read('advantage.pgn').split(/\n\s*\n(?=\[Event )/)[7]);
assert.equal(end.history().at(-1), 'Re8#');
assert.equal(drawn.fen().split(' ')[4], '100');
assert.equal(json('line').games[3].termination, 'FIFTY_MOVES');
