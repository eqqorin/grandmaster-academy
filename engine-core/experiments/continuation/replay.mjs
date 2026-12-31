// Replay the continuation experiment with the website's chess library independently of python-chess.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Chess} from '../../../assets/chess.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const digest = data => createHash('sha256').update(data).digest('hex');
const games = text => text.trim().split(/\n\s*\n(?=\[Event )/g);
const uci = game => game.history({verbose: true}).map(m => m.lan).join(' ');
const source = read('../quiescence/development.pgn');
const book = games(source);
const used = new Set();
const audit = {};
const mode = process.argv[2] ?? 'initial';
const stages = {initial: [32,['./']], followup: [96,['./','second/']], all: [128,['./','second/','combined/']]};
assert(Object.hasOwn(stages,mode));
const [total, directories] = stages[mode];
for (const base of directories) {
  const manifest = JSON.parse(read(base + 'matches.json'));
  for (const [name, entry] of Object.entries(manifest)) {
    const records = read(base + name + '.jsonl');
    const data = read(base + name + '.pgn');
    assert.equal(digest(data), entry.pgn_sha256);
    assert.equal(digest(records), entry.log_sha256);
    assert.equal(digest(source), entry.book);
    const pgn = games(data);
    const [header, ...pairs] = records.trim().split('\n').map(line => JSON.parse(line));
    assert.equal(pairs.pop().complete, true);
    assert.deepEqual(header.engine_sha256, entry.hashes);
    assert.equal(pairs.length, entry.opening_pairs);
    assert.equal(pgn.length, 2*pairs.length);
    const totals = [0,0,0], wins = [];
    let ordinal = 0, plies = 0;
    for (const [i, pair] of pairs.entries()) {
      assert.equal(pair.index, entry.offset+i);
      assert(!used.has(pair.index));
      used.add(pair.index);
      const start = new Chess();
      // The bundled reader rejects digits in the TeacherSHA256 tag. Only
      // the moves are needed here. The complete book bytes are hashed above.
      start.loadPgn(book[pair.index].split(/\n\s*\n/).at(-1));
      assert.equal(uci(start), pair.opening);
      assert.deepEqual(pair.games.map(g => g.white).sort(), [0,1]);
      for (const log of pair.games) {
        const board = new Chess();
        board.loadPgn(pgn[ordinal++]);
        assert.equal(uci(board), pair.opening + ' ' + log.moves);
        const h = board.getHeaders();
        assert.equal(Number(h.Round), pair.index+1);
        for (const [index, side] of ['White','Black'].entries()) {
          const j = log.white ^ index;
          assert.equal(h[side], entry.engines[j] + ' (' + entry.hashes[j].slice(0,12) + ')');
        }
        if (entry.reference) {
          assert.equal(h.ReferenceSkill, '20');
          assert.equal(h.ReferenceThreads, '1');
          assert.equal(h.ReferenceLimitStrength, 'false');
          assert.equal(h.Ponder, 'false');
          assert.equal(h.ReferenceNetwork, 'nn-1a298aa575a0.nnue');
          assert.equal(h.MoveTimeMs, '150');
        } else assert.equal(h.NodesPerMove, '12000');
        const result = board.isCheckmate() ? (board.turn()==='w' ? '0-1' : '1-0') : '1/2-1/2';
        if (board.isCheckmate()) assert.equal(h.Termination, 'checkmate');
        else {
          assert(board.isDraw());
          assert((h.Termination==='insufficient material' && board.isInsufficientMaterial()) ||
                 (h.Termination==='threefold repetition' && board.isThreefoldRepetition()) ||
                 (h.Termination==='stalemate' && board.isStalemate()) ||
                 (h.Termination==='fifty moves' && board.isDrawByFiftyMoves()));
        }
        assert.equal(h.Result, result);
        const points = result==='1/2-1/2' ? 1 : 2*Number((result==='1-0') === (log.white===0));
        assert.equal(points, log.score*2);
        totals[points]++;
        plies += board.history().length;
        if (entry.reference && points===2) wins.push({round:h.Round, fen:board.fen()});
      }
    }
    assert.deepEqual(totals, [entry.losses, entry.draws, entry.wins]);
    audit[name] = {pgn:entry.pgn_sha256, games:ordinal, plies, totals, referenceWinsByCrownforge:wins};
  }
}
assert.equal(used.size,total);
for(let i=0;i<total;i++) assert(used.has(i));
console.log(JSON.stringify(audit, null, 2));
