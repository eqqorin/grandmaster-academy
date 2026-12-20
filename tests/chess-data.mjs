import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from '../assets/chess.mjs';
const puzzles=JSON.parse(readFileSync(new URL('../assets/problems.json',import.meta.url),'utf8'));
const source=readFileSync(new URL('../courses.js',import.meta.url),'utf8');
const {courses}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const ids=new Set();
let moves=0;
for(const [id,fen,line,rating,theme] of puzzles){
  assert(!ids.has(id), 'Duplicate puzzle '+id);ids.add(id);
  assert(Number.isFinite(rating)&&line.length>0,'Invalid metadata '+id);
  const game=new Chess(fen);
  for(const m of line){game.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]});moves++;}
  if(/^mateIn/.test(theme))assert(game.isCheckmate(),'Missing mate '+id);
}
for(const [tier,name,idea,fen,line] of courses){
  const game=fen?new Chess(fen):new Chess();
  for(const m of line.split(' ')){game.move(m);moves++;}
}
console.log('Validated '+puzzles.length+' puzzles, '+courses.length+' courses, '+moves+' moves.');
