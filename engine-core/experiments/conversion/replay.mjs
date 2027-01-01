// Cross-check the PGN and both colors from the raw logs with the website's rules.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Chess} from '../../../assets/chess.mjs';
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const digest = value => createHash('sha256').update(value).digest('hex');
const split = data => data.trim().split(/\n\s*\n(?=\[Event )/);
const prefix='';
const tag=process.argv[2];
assert(/^(history|pressure|combined|revised)-(parent|external|fresh|repeat|check)$/.test(tag));
const manifest=JSON.parse(read(tag+'.json'));
const book=read(tag==='revised-parent'?'retest.pgn':tag.startsWith('combined-')?'deeper.pgn':'development.pgn');
const starts=new Set(), rounds=new Set();
const replays={};
for (const [name,m] of Object.entries(manifest)) {
  const log=read(prefix+name+'.jsonl'), pgn=read(prefix+name+'.pgn');
  assert.equal(digest(log),m.log_sha256);
  assert.equal(digest(pgn),m.pgn_sha256);
  assert.equal(digest(book),m.book);
  const [header,...pairs]=log.trim().split('\n').map(s=>JSON.parse(s));
  assert.deepEqual(header.engine_sha256,m.hashes);
  assert(pairs.pop().complete);
  const games=split(pgn);
  let i=0,plies=0;
  const scores=[0,0,0];
  for(const pair of pairs) {
    assert(!rounds.has(pair.index));
    rounds.add(pair.index);
    const expected=new Chess();
    expected.loadPgn(split(book)[pair.index].split(/\n\s*\n/).at(-1));
    assert.equal(expected.history({verbose:true}).map(x=>x.lan).join(' '),pair.opening);
    const key=expected.fen().split(' ').slice(0,4).join(' ');
    assert(!starts.has(key));
    starts.add(key);
    assert.deepEqual(pair.games.map(g=>g.white).sort(),[0,1]);
    for(const g of pair.games) {
      const game=new Chess(), raw=new Chess();
      game.loadPgn(games[i++]);
      const tags=game.getHeaders();
      const moves=(pair.opening+' '+g.moves).split(' ');
      assert.deepEqual(game.history({verbose:true}).map(x=>x.lan),moves);
      assert.equal(Number(tags.Round),pair.index+1);
      for (const [j,side] of ['White','Black'].entries()) {
        const index=j^g.white;
        assert.equal(tags[side],m.engines[index]+' ('+m.hashes[index].slice(0,12)+')');
      }
      for (const move of moves) {
        assert(!raw.isGameOver());
        assert.equal(raw.move(move).lan,move);
        plies++;
      }
      assert.equal(raw.fen(),game.fen());
      assert(raw.isGameOver());
      const result=raw.isCheckmate()?(raw.turn()==='b'?'1-0':'0-1'):'1/2-1/2';
      assert.equal(tags.Result,result);
      const value=raw.isCheckmate()?Number((result==='1-0')===(g.white===0)):0.5;
      assert.equal(g.score,value);
      scores[2*value]++;
    }
  }
  assert.equal(i,games.length);
  assert.deepEqual(scores,[m.losses,m.draws,m.wins]);
  replays[name]={games:i,plies,wins:scores[2],draws:scores[1],losses:scores[0]};
}
assert.equal(rounds.size,manifest[tag].opening_pairs);
console.log(JSON.stringify(replays,null,2));
