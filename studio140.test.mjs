// Run with node --test studio140.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {chapter,parsePGN,exportPGN,normalizeChapter} from './studio-tree140.js';
import {dueDate} from './studio140.js';
test('nested variations, a second chapter, arrows, rings and annotations round-trip',()=>{
  const tree=parsePGN('[Event "The Italian"]\n1.e4!? (1.d4 {[%cal Gd2d4] [%csl Rd4]} d5 (1... Nf6!?)) e5 2.Nf3 {Pressure} (2.Bc4) *\n[Event "Second"]\n1.c4 c5 *');
  tree[0].root.question='Which pawn?';
  assert.equal(tree.length,2);
  assert.deepEqual(tree[0].root.kids[1].marks,['Gd2d4','Rd4']);
  assert.deepEqual(tree[0].root.kids[1].kids.map(k=>k.san),['d5','Nf6']);
  assert.deepEqual(parsePGN(exportPGN({chapters:tree})),tree);
  assert.deepEqual(tree.map(normalizeChapter),tree);
});
test('black to move, underpromotion and empty chapter round trip',()=>{
  const t=[chapter('Promote','4k3/8/8/8/8/8/p7/4K3 b - - 0 31',['a2a1n']),chapter('Starter')];
  const pgn=exportPGN({chapters:t});assert.match(pgn,/31\.\.\. a1=N/);
  assert.deepEqual(parsePGN(pgn),t);
});
test('malformed and illegal moves fail safely',()=>{
  for(const pgn of ['1. e5','1. e4 (1. d4','1. e4 ()','1. e4 {','1. e4 e5 2. O-O',''])assert.throws(()=>parsePGN(pgn));
});
test('spaced interval increases after correct reviews and resets after a miss',()=>{
  let record;
  for(const days of [1,3,7,14,30,60,60]){
    record=dueDate(record,true,0);assert.equal(record.due,days*86400000);
  }
  assert.deepEqual(dueDate(record,false,0),{streak:0,due:600000});
});
