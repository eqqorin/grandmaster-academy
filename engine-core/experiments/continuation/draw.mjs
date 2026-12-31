// Check the three repetitions including en passant, castling rights and side.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Chess} from '../../../assets/chess.mjs';
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const report = JSON.parse(read('chances.json'));
const verified = JSON.parse(read('verified.json'));
const pgn = read('context-external.pgn');
const hash = createHash('sha256').update(pgn).digest('hex');
assert.equal(verified.sha256,report.match_opponent);
assert.equal(verified.matches[0].pgn_sha256,hash);
assert.equal(report.screen.pgn_sha256,hash);
assert.equal(report.postgame_teacher,JSON.parse(read('../quiescence/verified.json')).sha256);
assert.deepEqual(report.settings,verified.reference);
const drawn = pgn.trim().split(/\n\s*\n(?=\[Event )/).filter(g=>g.includes('[Result "1/2-1/2"]'));
assert.equal(drawn.length,1);
const game = new Chess();
game.loadPgn(drawn[0]);
const h = game.getHeaders();
assert.equal(h.White,'gma-engine-v1.1-smp-tb ('+verified.matches[0].candidate.slice(0,12)+')');
assert.equal(h.Black,'Stockfish 19 ('+verified.sha256.slice(0,12)+')');
assert.equal(h.Round,report.draw.round);
assert.equal(h.Termination,'threefold repetition');
assert(game.isThreefoldRepetition());
assert.equal(game.fen(),report.draw.final);
const key = fen=>fen.split(' ',4).join(' ');
const moves = game.history({verbose:true});
const hits = [];
const board = new Chess();
for(const [i,m] of moves.entries()) {
  assert(!board.isGameOver());
  assert.equal(board.fen(),m.before);
  if(i>=16) {
    const row=report.draw.positions[i-16];
    assert.equal(row.ply,i+1);
    assert.equal(row.played,m.san);
    assert.equal(row.white_cp || 0, (row.analysis.score*(i%2===0?1:-1)) || 0);
    assert.equal(row.analysis.requested,120000);
    assert(new Chess(m.before).move(row.analysis.choice));
  }
  board.move(m.san);
  if (key(board.fen())===key(game.fen())) hits.push({ply:i+1, move:m.san});
}
assert.equal(report.draw.positions.length,moves.length-16);
assert.equal(hits.length,3);
assert.deepEqual(hits.map(r=>r.ply),report.draw.occurrences);
console.log(JSON.stringify({pgn:hash,white:h.White,black:h.Black,round:h.Round,
  opening:moves.slice(0,16).map(m=>m.lan),result:h.Result,reason:h.Termination,
  repeated:key(game.fen()),hits,final:game.fen()},null,2));
