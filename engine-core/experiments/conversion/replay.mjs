// Cross-check both node-limited trials with the site's move generator and the new WASM build.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const here = process.argv[3] ? resolve(process.argv[3]) : new URL('.', import.meta.url);
const read = name => readFileSync(typeof here === 'string' ? resolve(here, name) :
  new URL(name, here), 'utf8').trim();
const lines = name => read(name).split('\n').map(row => JSON.parse(row));
const directory = process.argv[2];
const wasm = await import(pathToFileURL(resolve(directory, 'gma_engine.js')));
await wasm.default({module_or_path: readFileSync(resolve(directory, 'gma_engine_bg.wasm'))});
assert(wasm.nnue_loaded());
const decisions = JSON.parse(read('decisions.json'));
const [header, ...rows] = lines('matched.jsonl');
const source = new URL('../rook_endings/restricted/endgames.jsonl', import.meta.url);
const [, ...archive] = readFileSync(source, 'utf8').trim().split('\n').map(row => JSON.parse(row));
const timed = lines('endgames.jsonl')[0];
assert(rows.pop().complete);
assert.equal(rows.length, 40);
assert.equal(decisions.games.length, 6);
assert.deepEqual(header.sha256, decisions.sha256);
assert.deepEqual(header.sha256.slice(1), timed.engine_sha256);
assert.equal(header.nodes, 20000);
assert.equal(decisions.nodes, header.nodes);

const fresh = decisions.games.find(g => g.version === 'candidate' && g.index === 12);
for (const limit of [10000, 20000, 50000]) {
  const result = wasm.search_worker(fresh.fen, [], 64, 10000, limit, 0, false, '', undefined, false, 0);
  assert.equal(result.bestMove, 'c7d7');
  assert(result.nodes <= limit);
}

const totals = {};
for (const name of ['decisions', 'matched']) {
  const records = read(name + '.pgn').split(/\n\s*\n(?=\[Event )/);
  const games = name === 'decisions' ? decisions.games : rows.flatMap(row =>
    row.games.map(game => ({...game, index: row.index + 1, version: row.version, replayed_plies: 0})));
  assert.equal(games.length, records.length);
  let plies = 0, scripted = 0;
  for (const [i, game] of games.entries()) {
    const parsed = new Chess();
    parsed.loadPgn(records[i]);
    const h = parsed.getHeaders();
    const pair = archive[game.index - 1];
    assert.equal(h.FEN, pair.start.fen);
    assert.equal(Number(h.NodesPerMove), header.nodes);
    assert.equal(Number(h.ReplayedPlies), game.replayed_plies);
    assert.equal(h[game.white ? 'Black' : 'White'], 'Crownforge ' + game.version);
    assert.equal(h[game.white ? 'White' : 'Black'], 'Stockfish 19');
    const source = pair.games.find(g => g.white === game.white);
    const prefix = source.moves.split(' ').slice(0, game.replayed_plies);
    const moves = [...prefix, ...game.moves.split(' ')];
    assert.deepEqual(parsed.history({verbose:true}).map(m => m.lan), moves);
    const b = new Chess(h.FEN);
    const check = () => assert.equal(wasm.perft_bench(b.fen(), 1), BigInt(b.moves().length));
    for (const [j, move] of moves.entries()) {
      assert(!b.isGameOver());
      if (j === prefix.length && game.fen) assert.equal(b.fen(), game.fen);
      check();
      b.move(move);
    }
    check();
    scripted += prefix.length;
    plies += moves.length - prefix.length;
    assert.equal(b.fen(), parsed.fen());
    assert.equal(game.termination, h.Termination);
    if (b.isCheckmate()) {
      assert.equal(h.Result, b.turn() === 'b' ? '1-0' : '0-1');
      assert.equal(game.score, Number((b.turn() === 'b') === (game.white === 0)));
    } else {
      assert(b.isDraw());
      assert.equal(h.Result, '1/2-1/2');
      assert.equal(game.score, 0.5);
    }
  }
  totals[name] = {games: games.length, plies, scripted, wasm_counts: plies + scripted + games.length};
}
console.log(JSON.stringify(totals, null, 2));
