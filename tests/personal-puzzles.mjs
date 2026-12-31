import assert from 'node:assert/strict';
import {test} from 'node:test';
import {replay,selectPuzzles} from '../src/coaching/personalPuzzles.js';
import {explain_position} from '../supabase/functions/ai-chess-coach/engine.mjs';
const fen='2q3k1/8/8/3N4/8/8/6PP/6K1 w - - 0 14';
const real=explain_position(fen,'g2g3');
const edge={...real,evalBeforeCp:210,evalAfterCp:10,evalSwingCp:-200,second:{...real.second,scoreCp:60}};
const pick=(...points)=>selectPuzzles(points,'test','player',900);
test('inclusive thresholds, distinct runner-up, legal lines and top two unique positions',()=>{
  assert.equal(pick(edge).length,1);
  assert.equal(pick({...edge,evalAfterCp:11,evalSwingCp:-199}).length,0);
  assert.equal(pick({...edge,second:{...edge.second,scoreCp:61}}).length,0);
  for(const second of [null,{scoreCp:0,pv:edge.pv},{scoreCp:0,pv:['a1a3']}])
    assert.equal(pick({...edge,second}).length,0);
  assert.deepEqual(pick(real,real).map(p=>p.solution_pv),[real.pv]);
  const next=explain_position(fen.replace('14','15'),'g2g3');
  const picks=pick({...edge,fen:fen.replace('14','16')},real,next);
  assert.deepEqual(picks.map(p=>p.fen),[fen,next.fen]);
  assert.deepEqual(picks.map(p=>p.slot),[1,2]);
});
test('review, practice PGN and finished online game use pre-move FEN',()=>{
  const rows=replay({pgn:'1. f3 e5 2. g4 Qh4# 0-1'});
  assert.deepEqual(rows,replay({moves:['f2f3','e7e5','g2g4','d8h4']}));
  assert.equal(rows[2].side,'w');
  assert.equal(rows[2].played,'g2g4');
  const d=explain_position(rows[2].fen,rows[2].played);
  assert.match(d.pvSan.played,/Qh4#/);
});
