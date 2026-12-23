import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {coachDailyPlan,focusMetric} from '../coach-focus153.js';
import {lessonList} from '../curriculum142.js';

const today=22008,start=new Chess().fen();
const record=(id,day,miss)=>({source:id,day,start,moves:'e2e4 e7e5',side:'w',result:'1-0',
  all:{n:20,score:75},blunders:0,coach99:{capture:[5,miss]}});
const lesson=lessonList.find(l=>l.focus==='hangingPiece');
const choose=(focus,rating)=>{assert.equal(focus,'hanging');assert.equal(rating,800);return lesson};
const reviews=()=>[];
test('coach daily plan uses validated, recent reviews and gives comparable samples and one actionable lesson',()=>{
  const records=[1,2,3].map((i)=>record('recent'+i,today-i,1)).concat([15,16,17].map(i=>record('prior'+i,today-i,3)));
  records.push(record('old',today-70,5),record('future',today+1,5),{...records[0]},record('invalid',today,9));
  records.at(-1).blunders=21;
  const p=coachDailyPlan({records,rating:800,today,choose,reviews,cards:[{fen:start,solved:false},{fen:start,solved:1,dueDay:today+3}]});
  assert.equal(p.focus,'hanging');assert.equal(p.lesson,lesson.id);assert.equal(p.pending,1);assert.equal(p.recall,false);
  assert.match(p.text,/Based on 6 reviewed games and 120 moves/);
  assert.match(p.text,/Recent 14 days: miss rate 20% \(15 decisions, 3 games\); previous 14 days: 60%/);
  assert.match(p.text,/not proof of improvement/);assert.match(p.text,/Today · 8 minutes/);
  assert.ok(p.text.includes(lesson.title));
});
test('sparse evidence is disclosed, trend withheld, and a due lesson takes priority',()=>{
  const due=lessonList.find(l=>l.focus==='hangingPiece'&&l.id!==lesson.id);
  const p=coachDailyPlan({records:[record('one',today,1)],today,choose,
    reviews:()=>[{ready:true,lesson:due}]});
  assert.equal(p.lesson,due.id);assert.equal(p.recall,true);
  assert.match(p.text,/Early sample/);assert.doesNotMatch(p.text,/previous 14 days/);
  assert.match(p.text,/Recall /);
  const empty=coachDailyPlan({records:[],today,choose:()=>lesson,reviews});
  assert.match(empty.text,/Review a completed game/);
  assert.doesNotMatch(empty.text,/Recent 14 days/);
  assert.equal(focusMetric('hanging',[{r:record('invalid',today,6)}]).opportunities,0);
});
test('phase and blunder trend metrics count matched opportunities only',()=>{
  const rows=[1,2,3].map(i=>({r:{...record('g'+i,today-i,0),opening:{n:5,score:80},blunders:2}}));
  assert.deepEqual(focusMetric('opening',rows),{games:3,opportunities:15,kind:'accuracy',rate:80,enough:true});
  assert.deepEqual(focusMetric('defense',rows),{games:3,opportunities:60,kind:'blunders',rate:10,enough:true});
});
