import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { normalize, sample } from '../tools/export-training-data.mjs';

const row = {fen:'4k3/8/8/8/8/8/P7/4K3 w - - 0 5',ply:8,score_cp:800,best_move:'a2a3',game_result:'1-0'};
test('exclude early, checked, illegal, tactical and blowout labels',()=>{
  assert.ok(normalize(row,'stm'));
  for(const patch of [
    {ply:7},{score_cp:-801},{score_cp:801},{mate_in:3},{multi_pv:2},{score_cp:null},{best_move:'a2a5'},
    {fen:'4k3/8/8/8/8/1p6/P7/4K3 w - - 0 5',best_move:'a2b3'},
    {fen:'4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 5',best_move:'e5d6'},
    {fen:'4k3/P7/8/8/8/8/8/4K3 w - - 0 5',best_move:'a7a8q'},
    {fen:'4r1k1/8/8/8/8/8/8/4K3 w - - 0 5',best_move:'e1d1'}
  ]) assert.equal(normalize({...row,...patch},'stm'),undefined,JSON.stringify(patch));
});
test('white POV, stable game outcome, deduplication and equal quotas',async()=>{
  const rows=[];
  for (const score_cp of [-100,0,100]) {
    for (const side of ['w','b']) {
      const file=score_cp<0?'P7':score_cp===0?'1P6':'2P5';
      rows.push({...row,score_cp,fen:'4k3/8/8/8/8/8/'+file+'/4K3 '+side+' - - 0 6',
        best_move:side==='w'?'e1e2':'e8e7'});
    }
  }
  assert.match(normalize(rows[1],'stm').line,/\| 100 \| 1-0/);
  assert.match(normalize(rows[1],'white').line,/\| -100 \| 1-0/);
  const input=Readable.from([...rows,...rows].map(r=>JSON.stringify(r)+'\n'));
  const data=await sample(input,'stm',500000);
  assert.equal(data.count,6);
  assert.deepEqual(data.seen,[1,1,1,1,1,1]);
});
