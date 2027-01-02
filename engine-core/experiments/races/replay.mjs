// Replay the sparse endgame or middlegame matches with the website's chess library independently of python-chess.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {prefix as tag, offset, count, externalPairs, parentPairs, bookFile, bookCount, testsFile, read} from './source.mjs';
import {Chess} from '../../../assets/chess.mjs';

const digest = data => createHash('sha256').update(data).digest('hex');
const games = text => text.trim().split(/\n\s*\n(?=\[Event )/g);
const uci = game => game.history({verbose: true}).map(m => m.lan).join(' ');
const source = read(bookFile);
const book = games(source);
assert.equal(book.length,bookCount);
const proof = JSON.parse(read('verified.json'));
const tests = JSON.parse(read(testsFile));
const starts = new Set();
const used = new Set();
const audit = {};
for (const base of ['./']) {
  const manifest = JSON.parse(read(base + 'matches.json'));
  for (const [name, entry] of Object.entries(manifest)) {
    const parent = parentPairs > 0 && name === tag + '-parent';
    const defaultPairs = count - externalPairs - parentPairs;
    assert.equal(name,tag + (entry.reference ? '-external' : parent ? '-parent' : '-default'));
    assert.equal(entry.offset,offset + (entry.reference ? 0 : externalPairs + (parent ? defaultPairs : 0)));
    assert.equal(entry.opening_pairs,entry.reference ? externalPairs : parent ? parentPairs : defaultPairs);
    const opponent = parent ? tests.engines[3] : tests.engines[0];
    assert.deepEqual(entry.hashes,[tests.engines[1],entry.reference ? proof.sha256 : opponent]);
    if(entry.reference){
      assert.equal(proof.games,2*externalPairs);
      if (testsFile==='screen.json') assert.equal(proof.sha256,tests.engines[2]);
      assert.equal(proof.matches[0].pgn_sha256,entry.pgn_sha256);
      assert.equal(proof.wins,entry.wins);
      assert.equal(proof.draws,entry.draws);
      assert.equal(proof.losses,entry.losses);
    }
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
      const hist=start.history({verbose:true});
      assert.equal(hist.length,16);
      for(const ply of [8,16]){
        const k=hist[ply-1].after.split(' ',2).join(' ');
        assert(!starts.has(k));
        starts.add(k);
      }
      assert.deepEqual(pair.games.map(g => g.white).sort(), [0,1]);
      for (const log of pair.games) {
        const board = new Chess();
        board.loadPgn(pgn[ordinal++]);
        assert.equal(uci(board), pair.opening + ' ' + log.moves);
        const beforeEnd=new Chess();
        for (const move of board.history()) {
          assert(!beforeEnd.isGameOver());
          beforeEnd.move(move);
        }
        assert.equal(beforeEnd.fen(),board.fen());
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
assert.equal(used.size,count);
assert.equal(starts.size,2*count);
console.log(JSON.stringify(audit, null, 2));
