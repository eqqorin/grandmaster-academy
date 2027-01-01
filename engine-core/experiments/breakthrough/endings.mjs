// Exact distance and clock checks using the public WASM worker interface.
import {Chess} from '../../../assets/chess.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const cases=JSON.parse(readFileSync(new URL('cases.json',import.meta.url)));
assert.equal(cases.length,1024);
const modules=[],digests=[];
for (const dir of process.argv.slice(2)) {
  const api=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
  const bytes=readFileSync(resolve(dir,'gma_engine_bg.wasm'));
  api.initSync({module:bytes});
  modules.push(api);
  digests.push(createHash('sha256').update(bytes).digest('hex'));
}
assert.equal(modules.length,2);
const go=(api,fen,depth)=>api.search_worker(fen,[],depth,10000,1000000,0,false,'',undefined,false,0);
const compare={};
for (const depth of [1,4]) {
  const groups={};
  for (const [fen,best,dtm,def] of cases) {
    const name=(fen.match(/[rR]/)?'rook':'queen')+(def?'Draw':'Win');
    const group=groups[name]??={total:0,old:0,trial:0,loss:0};
    const [a,b]=modules.map(m=>go(m,fen,depth));
    assert([a,b].every(v=>v.nodes>0&&(v.depth===depth||v.mateIn!=null)));
    group.total++;
    group.old+=Number(a.bestMove===best);
    group.trial+=Number(b.bestMove===best);
    group.loss+=Number(a.bestMove===best&&b.bestMove!==best);
    assert.equal(b.bestMove,best,fen);
    if (def) assert.equal(b.scoreCp,0,fen);
    else assert(b.mateIn!=null || b.scoreCp>0,fen);
  }
  compare[depth]=groups;
}
let plies=0,slowest=0;
for (const [fen,best,dtm,def] of cases) {
  // Move a saving defense one half-move back inside the winning limit.
  const full=fen.split(' ');full[4]=String(100-dtm);
  const game=new Chess(full.join(' '));
  const r=go(modules[1],game.fen(),32);
  assert.equal(r.bestMove,best,fen);
  assert.equal(r.pv.length,dtm,fen);
  assert.equal(r.mateIn,(def?-1:1)*Math.ceil(dtm/2),fen);
  assert.equal(r.scoreCp,null);
  for (const move of r.pv) {
    assert(!game.isGameOver());
    assert.equal(game.move(move).lan,move);
    plies++;
  }
  assert(game.isCheckmate(),fen);
  assert.equal(game.fen().split(' ')[4],'100');
  slowest=Math.max(slowest,dtm);
}
console.log(JSON.stringify({digests,compare,complete_lines:cases.length,plies,slowest},null,2));
