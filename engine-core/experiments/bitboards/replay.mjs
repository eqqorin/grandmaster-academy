// Replay PGN and raw logs with the site's chess library, independently of python-chess.
// Optionally compare the compiled WebAssembly legal count before and after each move.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
// Other experiments may repeat this opening suite from a different folder.
const logs = process.argv[3];
const readMatch = name => logs ? readFileSync(resolve(logs, name), 'utf8') : read(name);
const digest = data => createHash('sha256').update(data).digest('hex');
const openings = read('../../tests/openings.txt');
const lines = ['', ...openings.trim().split('\n')];
const directory = process.argv[2];
let wasm;
if (directory) {
  wasm = await import(pathToFileURL(resolve(directory, 'gma_engine.js')));
  await wasm.default({module_or_path: readFileSync(resolve(directory, 'gma_engine_bg.wasm'))});
  assert(wasm.nnue_loaded());
}
const report = {};
const check = b => {
  if (wasm) assert.equal(wasm.perft_bench(b.fen(), 1), BigInt(b.moves().length), b.fen());
};

for (const name of ['prior', 'reference']) {
  const log = readMatch(name + '.jsonl');
  const data = readMatch(name + '.pgn');
  const games = data.trim().split(/\n\s*\n(?=\[Event )/g);
  const [header, ...pairs] = log.trim().split('\n').map(line => JSON.parse(line));
  const totals = pairs.pop();
  assert.equal(header.openings_sha256, digest(openings));
  assert.equal(header.full_reference, name === 'reference');
  assert.equal(header.ms, header.full_reference ? 150 : 50);
  assert.equal(totals.complete, true);
  assert.equal(pairs.length, lines.length);
  assert.equal(games.length, 2 * pairs.length);
  let index = 0, plies = 0, wins = 0, draws = 0, losses = 0;
  for (const [i, pair] of pairs.entries()) {
    assert.equal(pair.index, i);
    assert.equal(pair.opening, lines[i]);
    assert.deepEqual(pair.games.map(g => g.white), [i % 2, 1 - i % 2]);
    for (const game of pair.games) {
      const parsed = new Chess();
      parsed.loadPgn(games[index++]);
      const tags = parsed.getHeaders();
      assert.equal(tags.MoveTimeMs, String(header.ms));
      assert.equal(Number(tags.Round), i + 1);
      for (const [side, tag] of ['White', 'Black'].entries()) {
        const j = side ^ game.white;
        assert.equal(tags[tag], pair.engines[j] + ' (' + header.engine_sha256[j].slice(0, 12) + ')');
      }
      const moves = [pair.opening, game.moves].filter(Boolean).join(' ').split(' ');
      assert.deepEqual(parsed.history({verbose: true}).map(m => m.lan), moves);
      const board = new Chess();
      for (const move of moves) {
        assert(!board.isGameOver());
        check(board);
        board.move(move);
        plies++;
      }
      check(board);
      assert.equal(parsed.fen(), board.fen());
      assert.equal(tags.Termination, game.termination.toLowerCase().replaceAll('_', ' '));
      let score;
      if (board.isCheckmate()) {
        assert.equal(tags.Termination, 'checkmate');
        assert.equal(tags.Result, board.turn() === 'w' ? '0-1' : '1-0');
        score = Number((board.turn() === 'b') === (game.white === 0));
        if (score) wins++;
        else losses++;
      } else {
        assert(board.isDraw());
        if (tags.Termination === 'threefold repetition') assert(board.isThreefoldRepetition());
        assert.equal(tags.Result, '1/2-1/2');
        score = 0.5;
        draws++;
      }
      assert.equal(score, game.score);
    }
  }
  assert.deepEqual([wins, draws, losses], [totals.wins, totals.draws, totals.losses]);
  report[name] = {wins, draws, losses, plies, wasm_counts: wasm ? plies + games.length : 0,
                  log_sha256: digest(log), pgn_sha256: digest(data)};
}
console.log(JSON.stringify(report, null, 2));
