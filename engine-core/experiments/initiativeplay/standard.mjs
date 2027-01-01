// Reconcile PGN, raw decisions and terminal positions using the website rules engine.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Chess} from '../../../assets/chess.mjs';
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const digest = data => createHash('sha256').update(data).digest('hex');
const race=process.argv[2]==='race';
const diagnostic=race||process.argv[2]==='diagnostic';
const verified=JSON.parse(read(race?'finish.json':diagnostic?'diagnostic.json':'standard.json'));
const ids=JSON.parse(read('builds.json'));
for (const name of diagnostic?Object.keys(verified):['start']) {
  const summary=diagnostic?verified[name]:verified, hashes=summary;
  const log=read(name+'.jsonl'), pgn=read(name+'.pgn');
  assert.equal(digest(log),hashes.log_sha256);
  assert.equal(digest(pgn),hashes.pgn_sha256);
  const entries=log.trim().split('\n').map(row=>JSON.parse(row));
  const games=pgn.trim().split(/\n\s*\n(?=\[Event )/);
  const played=entries.map(e=>e.game);
  const opening=diagnostic?summary.history.split(' '):[];
  assert.equal(opening.length,race?80:diagnostic?62:0);
  assert.equal(games.length,2);
  assert.deepEqual(played.map(g=>g.white).sort(),[0,1]);
  const totals=[0,0,0];
  for (const [i,record] of played.entries()) {
    const board=new Chess(), game=new Chess();
    game.loadPgn(games[i]);
    const h=game.getHeaders();
    assert.equal(h.MoveTimeMs,diagnostic?String(summary.ms):'2000');
    assert.equal(h.OpeningPlies,String(opening.length));
    assert.equal(h.ReferenceLimitStrength,'false');
    assert.equal(h.ReferenceSkill,'20');
    assert.equal(h.ReferenceThreads,'1');
    assert.equal(h.Ponder,'false');
    assert(h[record.white?'Black':'White'].endsWith('('+ids[diagnostic?summary.model:'challenge'].slice(0,12)+')'));
    assert.equal(h[record.white?'White':'Black'],'Stockfish 19 ('+ids.reference.slice(0,12)+')');
    const moves=opening.concat(record.moves.split(' '));
    assert.deepEqual(moves,game.history({verbose:true}).map(m=>m.lan));
    for (const move of moves) {
      assert(!board.isGameOver());
      assert.equal(board.move(move).lan,move);
    }
    assert(board.isGameOver());
    assert.equal(board.fen(),game.fen());
    const score=board.isCheckmate()?(board.turn()==='w'?'0-1':'1-0'):'1/2-1/2';
    assert.equal(score,h.Result);
    const value=board.isCheckmate()?Number((score==='1-0')===(record.white===0)):0.5;
    assert.equal(record.score,value);
    totals[2*value]++;
    console.log(name,record.white?'black':'white',moves.length,score,h.Termination);
  }
  assert.deepEqual(totals,[summary.losses,summary.draws,summary.wins]);
}
