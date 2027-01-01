// Run after npm run build. Uses only Node, the site's rule engine and the WASM build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess, DEFAULT_POSITION } from '../assets/chess.mjs';
import { initSync, perft_bench, search_position, ranked_variations, search_worker } from '../src/engine/wasm/gma_engine.js';

const binary = new URL('../src/engine/wasm/gma_engine_bg.wasm', import.meta.url);
initSync({ module: readFileSync(binary) });

function inspect(fen, history, depth, milliseconds = 0) {
  const result = search_position(fen, history, depth, milliseconds);
  assert.deepEqual(Object.keys(result).sort(), [
    'bestMove', 'depth', 'engineId', 'mateIn', 'nodes', 'nps', 'pv', 'scoreCp'
  ]);
  assert.equal(result.engineId, readFileSync(new URL('../engine-core/weights/engine-id', import.meta.url),'utf8').trim());
  assert.equal(result.bestMove, result.pv[0] ?? null);
  assert.notEqual(result.scoreCp === null, result.mateIn === null);
  for (const field of ['nodes', 'nps', 'depth']) {
    assert.ok(Number.isSafeInteger(result[field]) && result[field] >= 0);
  }
  assert.ok(result.depth <= depth);
  const replay = new Chess(fen);
  for (const move of result.pv) assert.equal(replay.move(move).lan, move);
  if (result.mateIn !== null) assert.ok(replay.isCheckmate());
  return result;
}

test('perft and exact tactical results survive the JS boundary', () => {
  assert.equal(perft_bench(DEFAULT_POSITION, 4), 197281n);
  const r = inspect('7k/8/5K2/8/8/8/8/5Q2 w - - 0 1', [], 4);
  assert.equal(r.mateIn, 2);
  assert.equal(r.scoreCp, null);
  const mate = inspect('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1', [], 1);
  assert.equal(mate.mateIn, 0);
  assert.equal(mate.bestMove, null);
  const fork = inspect('2q3k1/8/8/3N4/8/8/6PP/6K1 w - - 0 1', [], 4);
  assert.equal(fork.bestMove, 'd5e7');
  assert.equal(fork.depth, 4);
  const promotion = inspect('8/P6k/8/8/8/8/8/K7 w - - 0 1', [], 3);
  assert.equal(promotion.bestMove, 'a7a8q');
});

test('history, invalid requests and a short time budget', () => {
  const fen = '7k/8/8/8/8/4q3/8/K7 w - - 8 12';
  const history = ['7k/8/8/8/8/4q3/8/1K6 b - - 5 10'];
  assert.ok(inspect(fen, history, 3).scoreCp < -800);
  assert.equal(inspect(fen, history.concat(history), 3).scoreCp, 0);
  for (const bad of ['bad', [null], ['invalid'], new Array(1025).fill(fen)]) {
    assert.throws(() => search_position(fen, bad, 4, 10));
  }
  assert.throws(() => search_position('invalid', [], 4, 10));
  const r = inspect(DEFAULT_POSITION, [], 64, 10);
  assert.ok(r.depth < 64);
  assert.ok(r.bestMove);
});

test('compare legal counts and replay every PV on 96 deterministic game positions', () => {
  let seed = 271828;
  for (let sample = 0; sample < 4; sample++) {
    const game = new Chess();
    const history = [];
    for (let ply = 0; ply < 24; ply++) {
      const fen = game.fen();
      const legal = game.moves({ verbose: true });
      assert.equal(perft_bench(fen, 1), BigInt(legal.length), fen);
      const result = inspect(fen, history, 2);
      assert.ok(legal.some(m => m.lan === result.bestMove), fen);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      history.push(fen);
      game.move(legal[seed % legal.length]);
    }
  }
});

test('one-ply pawn endings preserve the only win and the only drawing defense', () => {
  for (const [fen, expected] of [
    ['8/8/7p/3k4/8/8/2K5/8 b - - 0 1', 'd5e4'],
    ['8/8/8/1k6/4K3/2p5/8/8 w - - 0 1', 'e4d3'],
  ]) {
    const result = inspect(fen, [], 1);
    assert.equal(result.bestMove, expected);
    assert.equal(result.mateIn, null);
  }
});

test('private search memory is isolated across requests and generation wrap', () => {
  const signature = () => {
    const {bestMove, depth, nodes, pv, scoreCp, mateIn} =
      search_position(DEFAULT_POSITION, [], 3, 0);
    assert.equal(depth, 3);
    return {bestMove, depth, nodes, pv, scoreCp, mateIn};
  };
  const fresh = signature();
  const checked = '7k/8/8/3pP3/4K3/8/8/8 w - d6 0 1';
  for (let i = 1; i <= 512; i++) {
    if (i % 64 === 0 || i === 1) {
      assert.deepEqual(signature(), fresh);
    } else {
      assert.equal(search_position(checked, [], 1, 0).depth, 1);
    }
  }
});

test('two pawns against a bare king preserve sole wins and drawing captures', () => {
  for (const [fen, expected] of [
    ['8/8/8/8/k7/P7/2P5/7K w - - 0 1', 'c2c4'],
    ['8/k7/7p/2K1p3/8/8/8/8 b - - 0 1', 'h6h5'],
    ['5K2/8/8/8/8/5P2/P3k3/8 b - - 0 1', 'e2f3'],
    ['8/8/8/p3p3/3K4/8/7k/8 w - - 0 1', 'd4e5'],
  ]) {
    for (const depth of [1, 4, 8]) {
      const result = inspect(fen, [], depth);
      assert.equal(result.bestMove, expected);
      assert.equal(result.mateIn, null);
    }
  }
});

test('a repeated check still loses until a third visit is possible', () => {
  const game = new Chess('7k/8/5KQ1/8/8/8/8/8 w - - 0 1');
  const history = [];
  for (let i = 0; i < 2; ++i) {
    for (const move of ['Qf5', 'Kg8', 'Qg6+']) {
      history.push(game.fen());
      game.move(move);
    }
    const result = inspect(game.fen(), history, 3);
    if (i === 0) assert.equal(result.mateIn, -1);
    else {
      assert.equal(result.scoreCp, 0);
      assert.equal(result.bestMove, 'g8h8');
    }
    history.push(game.fen());
    game.move('Kh8');
  }
  assert.ok(game.isThreefoldRepetition());
  for (const past of [history, [...history, game.fen()]]) {
    const result = inspect(game.fen(), past, 3);
    assert.equal(result.bestMove, null);
    assert.equal(result.scoreCp, 0);
  }
});

test('choose the winning capture when both king and pawn can take a knight', () => {
  const fen = '8/8/p7/kN6/4K3/8/8/8 b - - 0 1';
  for (const depth of [1, 4, 8]) {
    assert.equal(inspect(fen, [], depth, 5000).bestMove, 'a6b5');
    const [, ...lines] = ranked_variations(fen, [], depth, 5000, 1000000).split('\n');
    assert.ok(lines.some(s => /^cp 0 a5b5\b/.test(s)));
    assert.ok(lines.some(s => /^cp [1-9]\d* a6b5\b/.test(s)));
  }
});

test('lone rook and queen respect the last move before a draw', () => {
  for (const [fen, move, plies, defending] of [
    ['8/6k1/8/8/8/8/1K6/7r b - - 77 50', 'h1h3', 23, false],
    ['8/6k1/8/8/8/8/1K6/7r w - - 73 50', 'b2c3', 28, true],
    ['8/8/8/1k6/5q2/8/2K5/8 b - - 93 50', 'b5c4', 7, false],
    ['8/8/8/8/5Q2/8/2k5/4K3 b - - 89 50', 'c2d3', 12, true],
  ]) {
    const shallow = inspect(fen, [], 1);
    assert.equal(shallow.bestMove, move);
    if (defending) assert.equal(shallow.scoreCp, 0);
    else assert.ok(shallow.scoreCp > 0);
    const fields = fen.split(' ');
    fields[4] = String(100 - plies);
    const full = inspect(fields.join(' '), [], 32);
    assert.equal(full.bestMove, move);
    assert.equal(full.mateIn, (defending ? -1 : 1) * Math.ceil(plies / 2));
    assert.equal(full.pv.length, plies);
    fields[4] = String(101 - plies);
    assert.equal(inspect(fields.join(' '), [], 4).scoreCp, 0);
  }
});

test('an interrupted worker takes mate or prevents an immediate loss', () => {
  const win = '6k1/5ppp/8/8/8/8/2P2PPP/R1qB2K1 w - - 99 60';
  const defend = '5k2/pp3pp1/7p/8/3nP3/2rq1P2/3N2PP/4K2R w - - 0 30';
  for (const nodes of [0, 1]) {
    const go = (fen, history = []) =>
      search_worker(fen, history, 8, 10000, nodes, 0, false, '', undefined, false, 0);
    const mate = go(win);
    assert.equal(mate.depth, 0);
    assert.equal(mate.nodes, nodes);
    assert.equal(mate.mateIn, 1);
    assert.equal(mate.scoreCp, null);
    assert.deepEqual(mate.pv, ['a1a8']);
    const board = new Chess(win);
    board.move(mate.bestMove);
    assert.ok(board.isCheckmate());
    const save = go(defend);
    assert.equal(save.bestMove, 'e1f2');
    assert.equal(save.nodes, nodes);
    assert.equal(save.depth, 0);
    const defense = new Chess(defend);
    defense.move(save.bestMove);
    assert.ok(defense.moves().every(s => !s.endsWith('#')));
    const cycle = new Chess(win.replace('99 60', '91 56'));
    const past = [];
    for (let i = 0; i < 2; i++) {
      for (const move of ['a1b1', 'c1d2', 'b1a1', 'd2c1']) {
        past.push(cycle.fen());
        cycle.move(move);
      }
    }
    assert.equal(cycle.fen(), win);
    assert.ok(cycle.isThreefoldRepetition());
    const repeat = go(win, past);
    assert.equal(repeat.bestMove, null);
    assert.equal(repeat.scoreCp, 0);
  }
});
