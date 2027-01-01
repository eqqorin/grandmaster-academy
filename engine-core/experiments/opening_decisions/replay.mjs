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

const retry = JSON.parse(read('retry.json'));
const original = read('../conversion/guarded/reference.pgn').split(/\n\s*\n(?=\[Event )/);
const source = new Chess();
source.loadPgn(original[8]);
const moves = b => b.history({verbose: true}).map(m => m.lan);
const prefix = moves(source).slice(0, retry.scripted);
const records = read('retry.pgn').split(/\n\s*\n(?=\[Event )/);
assert.equal(records.length, 2);
assert.equal(retry.games.length, 2);
assert.equal(prefix.length, 38);
const signature = retry.sha256;
for (const name of ['nodes-10000', 'nodes-20000']) {
  assert.deepEqual(JSON.parse(read(name + '.json')).sha256, signature.slice(0, 2));
}
assert.deepEqual(JSON.parse(read('archives.json')).sha256, signature);
let plies = 0;
for (const [i, game] of retry.games.entries()) {
  const b = new Chess();
  const parsed = new Chess();
  parsed.loadPgn(records[i]);
  const tags = parsed.getHeaders();
  assert.equal(tags.White, 'Crownforge ' + game.version);
  assert.equal(tags.Black, 'Stockfish 19');
  assert.equal(Number(tags.ReplayedPlies), prefix.length);
  assert.equal(Number(tags.NodesPerMove), retry.nodes);
  const played = [...prefix, ...game.moves.split(' ')];
  assert.deepEqual(moves(parsed), played);
  const check = () => assert.equal(wasm.perft_bench(b.fen(), 1), BigInt(b.moves().length));
  for (const [j, token] of played.entries()) {
    if (j === prefix.length) assert.equal(b.fen(), retry.start);
    assert(!b.isGameOver());
    check();
    b.move(token);
    plies++;
  }
  check();
  assert.equal(b.fen(), parsed.fen());
  assert.equal(tags.Termination, game.termination);
  if (b.isCheckmate()) {
    assert.equal(tags.Result, b.turn() === 'b' ? '1-0' : '0-1');
    assert.equal(game.score, Number(b.turn() === 'b'));
  } else {
    assert(b.isDraw());
    assert.equal(tags.Result, '1/2-1/2');
    assert.equal(game.score, 0.5);
  }
}
const b = new Chess();
const history = [];
for (const token of prefix) {
  history.push(b.fen());
  b.move(token);
}
const trial = retry.games.find(g => g.version === 'trial');
const search = (fen, past, limit) => wasm.search_worker(fen, past, 64, 10000, limit, 0, false, '', undefined, false, 0);
let checks = 0;
for (const [label, past] of [['history', history.slice(-3)], ['standalone', []]]) {
  for (const entry of trial[label]) {
    const response = search(retry.start, past, entry.limit);
    assert.equal(response.bestMove, 'a1a3');
    assert.equal(new Chess(retry.start).move(response.bestMove).san, entry.move);
    assert.equal(response.depth, entry.depth);
    assert.equal(response.nodes, entry.nodes);
    checks++;
  }
}
assert.equal(search(retry.after_re1, [], 1200).bestMove, 'f7a2');
const retryStats = {games: records.length, plies, legalCounts: plies + records.length,
  searchComparisons: checks, bishopMove: 'f7a2'};

const archives = JSON.parse(read('archives.json'));
const archive = archives.positions[13];
const archived = new Chess();
const originalGames = read('../../' + archive.source).split(/\n\s*\n(?=\[Event )/);
archived.loadPgn(originalGames[archive.game - 1]);
const forward = moves(archived).slice(0, archive.ply);
const totals = {};
for (const name of ['outcomes', 'confirm']) {
  const data = JSON.parse(read(name + '.json'));
  const games = read(name + '.pgn').split(/\n\s*\n(?=\[Event )/);
  assert.deepEqual(data.sha256, signature);
  assert.equal(games.length, 6);
  assert.equal(data.games.length, games.length);
  let count = 0;
  for (const [i, game] of data.games.entries()) {
    const parsed = new Chess();
    parsed.loadPgn(games[i]);
    const h = parsed.getHeaders();
    const limit = game.limit ?? data.nodes;
    assert.equal(Number(h.NodesPerMove), limit);
    assert.equal(h[game.white ? 'Black' : 'White'], 'Crownforge ' + game.version);
    assert.equal(h[game.white ? 'White' : 'Black'], 'Stockfish 19');
    const prefix = game.prefix ? forward : [];
    assert.equal(Number(h.ReplayedPlies), prefix.length);
    const position = game.fen ?? data.start;
    const played = game.moves.split(' ');
    assert.deepEqual(moves(parsed), [...prefix, ...played]);
    const board = game.prefix ? new Chess() : new Chess(position);
    const check = () => assert.equal(wasm.perft_bench(board.fen(), 1), BigInt(board.moves().length));
    for (const token of prefix) {
      check();
      board.move(token);
      count++;
    }
    assert.equal(board.fen(), position);
    if (game.version === 'trial' && !prefix.length) {
      const fresh = search(position, [], limit);
      assert.equal(fresh.bestMove, played[0]);
      if (game.index === 14) assert.equal(fresh.bestMove, 'a3b3');
    }
    for (const token of played) {
      assert(!board.isGameOver());
      check();
      board.move(token);
      count++;
    }
    check();
    assert.equal(board.fen(), parsed.fen());
    assert.equal(h.Termination, game.termination);
    if (board.isCheckmate()) {
      assert.equal(h.Result, board.turn() === 'b' ? '1-0' : '0-1');
      assert.equal(game.score, Number((board.turn() === 'b') === (game.white === 0)));
    } else {
      assert(board.isDraw());
      assert.equal(h.Result, '1/2-1/2');
      assert.equal(game.score, 0.5);
    }
  }
  totals[name] = {games: games.length, plies: count, legalCounts: count + games.length};
}
console.log(JSON.stringify({retry: retryStats, ...totals}, null, 2));
