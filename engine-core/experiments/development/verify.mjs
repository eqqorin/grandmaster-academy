// Replay the archived games with chess.js and reproduce the trial's searches in WASM.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').trim();
const json = name => JSON.parse(read(name + '.json'));
const dir = process.argv[2];
const wasm = await import(pathToFileURL(resolve(dir, 'gma_engine.js')));
await wasm.default({module_or_path: readFileSync(resolve(dir, 'gma_engine_bg.wasm'))});
assert(wasm.nnue_loaded());
const original = json('original');
const [parent, trial, sf] = original.sha256;
assert.notEqual(parent, trial);
assert.deepEqual(json('../queen_forks/normal').sha256, [parent, sf]);
const diagnosis = json('diagnosis');
assert.equal(diagnosis.sha256, sf);
assert.equal(diagnosis.decisions.length, 32);
for (const n of [10000, 20000]) {
  const result = json(n);
  assert.equal(result.nodes, n);
  assert.deepEqual(result.sha256, [parent, trial]);
  assert.equal(result.other.count + result.opening.count, 1279);
  assert.equal(result.other.signatures_changed, 0);
  for (const section of [result.other, result.opening]) {
    assert.deepEqual(section.gained, []);
    assert.deepEqual(section.lost, []);
  }
}

for (const [name, source] of [['default', parent], ['trial', trial]]) {
  const result = json(name + '-parity');
  assert.equal(result.sha256[0], source);
  assert.equal(result.nodes, 10000);
  assert.equal(result.other.count + result.opening.count, 1279);
  assert.equal(result.other.signatures_changed + result.opening.signatures_changed, 0);
}

const traces = json('trace');
assert.deepEqual(traces.sha256, [parent, trial]);
assert.equal(traces.records.length, 2);
let matched = 0, searches = 0, traced = 0;
const records = [];
for (const name of ['original', 'openings']) {
  const report = json(name);
  assert.deepEqual(report.sha256, original.sha256);
  assert.deepEqual(report.reference, original.reference);
  assert.equal(report.records.length, name === 'original' ? 4 : 40);
  for (const r of report.records) {
    const board = new Chess(), history = [];
    for (const token of r.history.split(' ')) {
      history.push(board.fen());
      board.move(token);
    }
    assert.equal(board.fen(), r.fen);
    assert.equal(history.length, r.plies);
    const half = Number(r.fen.split(' ')[4]);
    const run = (budget, depth = 64) => {
      searches++;
      return wasm.search_worker(r.fen, half ? history.slice(-half) : [], depth, 10000,
        budget, 0, false, '', undefined, false, 0);
    };
    const s = run(r.budget);
    assert.deepEqual([s.bestMove, s.depth, s.nodes], [r.trial.move, r.trial.depth, r.trial.nodes]);
    assert.equal(board.move(s.bestMove).san, r.trial.san);
    board.undo();
    const trace = traces.records.find(t => t.fen === r.fen);
    if (trace) {
      for (const step of trace.trial) {
        const result = run(500000, step.depth);
        assert.deepEqual([result.depth, result.nodes, result.scoreCp],
          [step.depth, step.nodes, step.score]);
        assert.equal(board.move(result.bestMove).san, step.move);
        board.undo();
        traced++;
      }
    }
    if (name === 'original') {
      const target = diagnosis.decisions.find(d => d.game === r.index && d.fen === r.fen);
      assert.equal(target.played, r.prior.san);
      if (r.trial.san === target.best) matched++;
      else console.log('Still off target', r.trial.san, 'vs', target.best, r.fen);
      assert.deepEqual(Object.keys(r.retries).map(Number), [20000,50000,100000,200000]);
      for (const [budget, moves] of Object.entries(r.retries)) {
        assert.equal(board.move(run(Number(budget)).bestMove).san, moves[1]);
        board.undo();
      }
    }
    if (r.prior.move !== r.trial.move) {
      assert.equal(r.delta, r.trial.reference_cp - r.prior.reference_cp);
      records.push({group:name, ...r});
    }
  }
}
assert.equal(traced, traces.records.reduce((n,t) => n+t.trial.length, 0));
console.log({searches, traced, matched, targets: 4});

function games(name) {
  return read(name + '.pgn').split(/\n\s*\n(?=\[Event )/).map(text => {
    const b = new Chess();
    b.loadPgn(text);
    const tags = b.getHeaders();
    const result = b.isCheckmate() ? (b.turn() === 'w' ? '0-1' : '1-0') : '1/2-1/2';
    assert(b.isGameOver(), name + ' ' + tags.Round);
    assert.equal(tags.Result, result);
    const score = result === '1-0' ? 1 : result === '0-1' ? 0 : 0.5;
    return {tags, score, moves: b.history({verbose:true}).map(m => m.lan)};
  });
}

let verified = 0;
for (const [name,offset,size,nodes] of [['internal',80,16,10000], ['extended',96,32,20000]]) {
  const internal = json(name), pairs = games(name);
  assert.equal(internal.offset, offset);
  assert.equal(internal.nodes_per_move, nodes);
  assert.equal(internal.opening_pairs, size);
  assert(internal.complete);
  assert.deepEqual(internal.hashes, [trial, parent]);
  assert.equal(pairs.length, 2 * internal.opening_pairs);
  const histogram = [0,0,0,0,0], outcomes = [0,0,0];
  let pair = 0;
  for (const [i, game] of pairs.entries()) {
    const {tags, score, moves} = game;
    const white = tags.White.includes(trial.slice(0,12));
    assert(tags[white ? 'Black' : 'White'].includes(parent.slice(0,12)));
    assert.equal(Number(tags.Round), internal.offset + 1 + Math.floor(i/2));
    assert.equal(Number(tags.NodesPerMove), internal.nodes_per_move);
    const points = white ? score : 1-score;
    outcomes[2*points]++;
    if (i%2 === 0) {
      pair = points;
    } else {
      const first = pairs[i-1];
      assert.equal(tags.White, first.tags.Black);
      assert.equal(tags.Black, first.tags.White);
      assert.equal(tags.OpeningPlies, '16');
      assert.deepEqual(moves.slice(0,16), first.moves.slice(0,16));
      histogram[2*(pair+points)]++;
    }
  }
  assert.deepEqual(histogram, internal.pair_histogram);
  assert.deepEqual(outcomes, [internal.losses, internal.draws, internal.wins]);
  verified += pairs.length;
  console.log(name, {outcomes, histogram});
}
const previous = games('../minor_endings/line');
for (const name of ['normal','endings']) {
  const report = json(name), replay = games(name);
  assert.equal(replay.length, 2);
  assert.equal(report.games.length, 2);
  assert.deepEqual(report.sha256, [trial, sf]);
  assert.deepEqual(report.settings, original.reference);
  for (const [i, g] of report.games.entries()) {
    const {tags, score, moves} = replay[i];
    assert.equal(tags[g.white ? 'Black' : 'White'], 'Crownforge trial');
    assert.equal(tags[g.white ? 'White' : 'Black'], 'Stockfish 19');
    assert.equal(g.score, g.white ? 1-score : score);
    assert.equal(g.termination, tags.Termination);
    let prefix = [];
    if (name === 'normal') {
      assert.equal(g.white, i);
      assert.equal(tags.MillisecondsPerMove, '150');
    } else {
      assert.deepEqual(g.source, i ? [2,94] : [6,90]);
      const [index,n] = g.source;
      prefix = previous[index-1].moves.slice(0,n);
      assert.equal(tags.NodesPerMove, '20000');
      const before = json('../queen_forks/line').games.find(x => x.source[0] === index &&
        x.source[1] === n && x.version === 'trial' && x.budget === 20000);
      assert.equal(g.moves, before.moves);
    }
    assert.equal(Number(tags.ReplayedPlies), prefix.length);
    assert.deepEqual(moves, [...prefix, ...g.moves.split(' ')]);
    assert.equal(moves.length - prefix.length, g.search.length);
  }
}
console.log('Verified games', verified + 4);

const deeper = json('recheck');
assert.equal(deeper.sha256, sf);
assert.equal(deeper.nodes, 1000000);
assert.equal(deeper.checks.length, records.length);
for (const [i,row] of deeper.checks.entries()) {
  const r = records[i];
  assert.deepEqual([row.group,row.index,row.fen], [r.group,r.index,r.fen]);
  const cp = move => row.choices[move].cp;
  assert.equal(row.delta, cp(r.trial.san) - cp(r.prior.san));
  for (const [move, choice] of Object.entries(row.choices)) {
    const board = new Chess(row.fen);
    const tokens = choice.line.replace(/\d+\.+/g, ' ').trim().split(/\s+/);
    assert.equal(tokens[0], move);
    for (const token of tokens) board.move(token);
  }
  if (r.group === 'original') {
    assert.equal(row.delta, r.delta);
    for (const move of Object.values(r.retries).flat()) assert(Number.isInteger(cp(move)));
  }
}
console.log('Verified deep comparisons', records.length);
