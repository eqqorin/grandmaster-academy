// Replay with the website rules engine. Labels come from python-chess.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {Chess} from '../../../assets/chess.mjs';
const cases=JSON.parse(readFileSync(new URL('cases.json',import.meta.url)));
const dir=process.argv[2],requireClean=process.argv.includes('--require-clean');
const m=await import(pathToFileURL(resolve(dir,'gma_engine.js')));
const bytes=readFileSync(resolve(dir,'gma_engine_bg.wasm'));
m.initSync({module:bytes});
const digest=createHash('sha256').update(bytes).digest('hex');
const groups={};
const fail=[];
const go=(fen,n,history=[])=>m.search_worker(fen,history,8,10000,n,0,false,'',undefined,false,0);
assert.equal(new Set(cases.map(r=>r.fen)).size,cases.length);
for(const {origin,fen,mate,safe} of cases){
  const group=safe?'syntheticDefense':origin.includes('/')?'gameMate':'puzzleMate';
  const g=groups[group]??={total:0,correct:0,reportedMate:0};
  g.total++;
  const result=go(fen,0);
  assert.equal(result.nodes,0);
  assert.equal(result.depth,0);
  assert.deepEqual(result.pv,[result.bestMove]);
  const one=go(fen,1);
  assert.deepEqual(one.pv,result.pv);
  assert.equal(one.nodes,1);
  assert.equal(one.depth,0);
  const board=new Chess(fen);
  assert.equal(board.move(result.bestMove).lan,result.bestMove);
  const correct=(mate||safe).includes(result.bestMove);
  if(mate) assert.equal(board.isCheckmate(),correct);
  else assert.equal(!board.moves().some(x=>x.endsWith('#')),correct);
  if(correct)g.correct++;else fail.push({origin,fen,selected:result.bestMove,expected:mate||safe});
  if(result.mateIn===1)g.reportedMate++;
  if(requireClean){
    assert(correct,fen);
    if(mate){
      assert.equal(result.mateIn,1);
      assert.equal(result.scoreCp,null);
      assert.equal(one.mateIn,1);
    }
  }
}
console.log(JSON.stringify({digest,groups,fail},null,2));
