// Compare first-move decisions and report every regression. No engine calls.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../../../assets/chess.mjs';

function summarize(Chess, read, assert) {
  const data = read('diagnostic.json');
  const early = new Map(read('contexts.json').map(r => [r.fen, r]));
  const games = read('matches.json');
  const reference = read('verified.json');
  const [control, trial, opponent] = data.engines;
  assert.deepEqual(games['context-external'].hashes, [trial, opponent]);
  assert.deepEqual(games['context-default'].hashes, [trial, control]);
  assert.equal(reference.sha256, opponent);
  assert.equal(reference.games, 16);
  assert.deepEqual(data.reference,reference.reference);
  assert.equal(early.size, 15);
  const changes = new Map();
  const totals = [];
  for(const n of [10000,20000]) {
    const r = read('test-'+n+'.json');
    assert.equal(r.checks,1279);
    assert.equal(r.nodes,n);
    assert.deepEqual(r.engines,[control,trial]);
    let gained = 0, lost = 0;
    const found = new Set();
    for(const row of r.changes) {
      assert(!found.has(row.id));
      found.add(row.id);
      const b = new Chess(row.fen);
      for (const san of row.chosen) { b.move(san); b.undo(); }
      const [a,t] = row.chosen.map(c=>c===row.answer);
      assert(a!==t);
      if(t)gained++;else lost++;
      const entry = changes.get(row.id) || {id:row.id, fen:row.fen, answer:row.answer, results:[]};
      assert.equal(row.fen,entry.fen);
      assert.equal(row.answer,entry.answer);
      entry.results.push({nodes:n,chosen:row.chosen});
      changes.set(row.id,entry);
    }
    assert.equal(r.scores[1]-r.scores[0],gained-lost);
    totals.push({nodes:n,scores:r.scores,gained,lost});
  }
  const repeats = [...changes.values()].filter(c=>c.results.length===2);
  const rows = [];
  for(const item of data.cases) {
    const fixture=early.get(item.fen);
    const b=new Chess(item.fen);
    assert(fixture && fixture.ply===item.ply && fixture.round===item.round);
    early.delete(item.fen);
    for(const [move,r] of Object.entries(item.forced)) {
      assert.equal(move,r.choice);
      assert.equal(r.requested,440000);
      assert(r.used>0);
      b.move(move); b.undo();
    }
    for(const [i,pair] of item.comparisons.entries()) {
      const n = [120000,1920000][i];
      for(const r of pair)assert(r.requested===n && r.used>0 && r.used<=n);
      const choices = pair.map(r=>r.choice);
      const scores = choices.map(move=>item.forced[move].score);
      assert.equal(scores[1]-scores[0],item.delta[i]);
      rows.push({round:item.round,ply:item.ply,nodes:n,played:item.played,
        suggested:item.suggestion,choices,scores,delta:item.delta[i]});
    }
  }
  assert.equal(early.size,0);
  const archive = [120000,1920000].map((n,i)=>{
    const subset=rows.filter(r=>r.nodes===n);
    assert.equal(subset.length,[15,3][i]);
    return {nodes:n,positions:subset.length,changed:subset.filter(r=>r.choices[0]!==r.choices[1]).length,
      better:subset.filter(r=>r.delta>0).length,worse:subset.filter(r=>r.delta<0).length,
      equal:subset.filter(r=>!r.delta).length};
  });
  return {totals,repeats,archive,rows};
}

const read = path => JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
console.log(JSON.stringify(summarize(Chess,read,assert),null,2));
