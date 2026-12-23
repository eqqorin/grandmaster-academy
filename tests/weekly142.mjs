import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {monday,assess,schedule,checkpoint,grade,keep,mountWeekly} from '../weekly142.js';
import {lessonDoc} from '../curriculum142.js';
import {weeklyResults142} from '../training.js?v=123';

const now=Math.floor(Date.now()/86400000),week=monday(now);
const sample=(source,changes={})=>({source,day:now,moves:'e2e4 e7e5',start:new Chess().fen(),side:'w',result:'1-0',all:{score:80,n:20},blunders:0,...changes});
const answer=(c,i,success,san=c.root.kids[0].san)=>({chapterIndex:i,fen:c.fen,san,success});

test('Monday UTC rollover, accurate review windows, focus evidence and no invented weaknesses',()=>{
  const day=Date.UTC(2026,11,21)/86400000;
  for(let i=0;i<=6;i++)assert.equal(monday(day+i),day);
  assert.equal(monday(day-1),day-7);assert.equal(monday(day+7),day+7);
  for(const [rating,focus] of [[500,'hanging'],[800,'tactics'],[1300,'opening'],[2200,'endgame']]){
    const a=assess([],now,rating);
    assert.equal(a.focus,focus);assert.equal(a.sample,0);
    assert.match(a.reason,/Review a game/);
  }
  const rows=[sample('1',{coach99:{mate:[3,2]}}),sample('1'),sample('yesterday',{day:week-1}),
    sample('old',{day:now-28}),sample('future',{day:now+1})];
  const result=assess(rows,now,2400);
  assert.equal(result.sample,2);assert.equal(result.focus,'mates');assert.match(result.reason,/2 of 3/);
  assert.equal(result.prior.games,1);assert.equal(result.now.games,1);
  for(const [r,target] of [[{opening:{n:8,score:55}},'opening'],[{endgame:{n:8,score:66}},'endgame'],
      [{blunders:5},'defense'],[{coach99:{check:[1,1]}},'tactics'],[{coach99:{capture:[1,1]}},'hanging']])
    assert.equal(assess([sample('1',r)],now,1800).focus,target);
  assert.equal(assess(Array.from({length:30},(_,i)=>sample(i+'g')),now,800).sample,20);
});
test('two lessons, six distinct test boards and no overlap at every focus, rating and weekly rotation',()=>{
  for(const focus of ['mates','opening','endgame','hanging','tactics','defense']){
    for(const r of [400,900,1600,2500])for(let j=0;j<4;j++){
      const plan=schedule(focus,r,week+j*7);
      assert.equal(new Set([...plan.lessons,...plan.tests]).size,5);
      const boards=plan.lessons.flatMap(id=>lessonDoc(id).chapters.map(c=>c.fen));
      for(const stage of [0,1]){
        const doc=checkpoint(plan,stage);assert.equal(doc.chapters.length,3);
        for(const c of doc.chapters){
          boards.push(c.fen);assert.ok(c.root.question);
          for(const k of c.root.kids){
            assert.equal(k.kids.length,0);
            assert.ok(new Chess(c.fen).move(k.san));
          }
        }
      }
      assert.equal(new Set(boards.map(x=>x.split(' ')[0])).size,10);
    }
  }
});
test('first attempts survive interruption, out-of-order moves, answer reveals and retries',()=>{
  const doc=checkpoint(schedule('defense',1100,week),0),[a,b,c]=doc.chapters;
  const partial=[],scores=[];
  const done=(total,entries)=>scores.push([total,entries]);
  const play=grade(doc,done,[],x=>partial.push(x));
  play(answer(b,1,true));play(answer(a,0,true,'fake'));assert.equal(partial.length,0);
  play({...answer(a,0,false),attempt:true});play(answer(a,0,true));
  assert.deepEqual(partial,[[0]]);
  const resume=grade(doc,done,partial.at(-1),x=>partial.push(x));
  resume(answer(a,0,true));resume(answer(b,1,true));
  assert.deepEqual(partial,[[0],[0,1]]);
  resume({...answer(c,2,false),attempt:true});resume(answer(c,2,false));resume(answer(c,2,true));
  assert.deepEqual(scores,[[1,[0,1,0]]]);
  const history=Array.from({length:15},(_,i)=>({week:week-7*i}));
  const recent=keep(history,{week,before:2});assert.equal(recent.length,12);
  assert.equal(recent[0].before,2);assert.equal(recent[11].week,week-77);
});
test('accept any legal mating move in a weekly check, including rook underpromotion',()=>{
  const chapters=[lessonDoc('mateIn1-2-b').chapters[1],lessonDoc('mateIn1-3-a').chapters[0],lessonDoc('mateIn1-5-b').chapters[0]];
  let score=null;
  const mark=grade({chapters},s=>{score=s});
  chapters.forEach((c,i)=>{
    assert.equal(c.root.kids.length,2);
    for(const k of c.root.kids){const game=new Chess(c.fen);game.move(k.san);assert.ok(game.isCheckmate())}
    mark(answer(c,i,true,c.root.kids[1].san));
  });
  assert.equal(score,3);
});
test('weekly coach end-to-end from starting check to two lessons, follow-up, history and repeat',()=>{
  const map=new Map();
  globalThis.localStorage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)};
  globalThis.window={inMatch:false};
  let ui,session;
  const add=(p,tag,text='',cls='')=>{
    const n={tag,text,cls,before(){}};ui.push(n);p.lastChild=n;return n;
  };
  const row=p=>add(p,'div');
  const button=(p,t,act)=>Object.assign(add(p,'button',t),{act});
  const render=()=>{
    ui=[];session=null;
    mountWeekly({replaceChildren(){}},{get:(k,d)=>k==='memory85'?[sample('game')]:d,day:now,add,row,button,train:(doc,cb,returnTo)=>{assert.equal(returnTo,'coach');session={doc,cb}}});
  };
  function run(pattern,correct=true){
    const b=ui.find(x=>x.tag==='button'&&pattern.test(x.text));assert.ok(b&&!b.disabled,pattern);
    b.act();assert.ok(session);
    const {doc,cb}=session;
    doc.chapters.forEach((c,i)=>{
      const g=new Chess(c.fen);
      for(let n=c.root;n?.kids.length;n=n.kids[0]){
        const san=n.kids[0].san;
        if(n.question)cb({fen:g.fen(),san,chapterIndex:i,success:correct});
        g.move(san);
      }
    });
    render();
  }
  render();assert.ok(ui.find(x=>x.text==='Check').disabled);
  run(/^Start weekly assessment$/,false);
  assert.equal(weeklyResults142()[0].before,0);
  run(/^Repeat$/);assert.equal(weeklyResults142()[0].before,0);
  run(/^Continue/);run(/^Continue/);
  assert.equal(!!ui.find(x=>x.text==='Check').disabled,false);
  run(/^Check$/);
  assert.equal(weeklyResults142()[0].after,3);assert.equal(weeklyResults142().length,1);
  assert.ok(ui.some(x=>x.text.includes('5 of 5 complete')));
  run(/^Review follow-up$/,false);assert.equal(weeklyResults142()[0].after,3);
});


test('repeated weaknesses outrank an isolated miss and phase sample excludes invalid accuracy',()=>{
 const records=Array.from({length:4},(_,i)=>sample('repeated'+i,{blunders:5,coach99:i===0?{mate:[1,1]}:undefined}));
 const a=assess(records,now,900);
 assert.equal(a.focus,'defense');
 assert.match(a.reason,/4 different reviews/);
 assert.equal(a.candidates.find(c=>c.focus==='mates').affected,1);
 const b=assess([sample('valid',{opening:{n:8,score:45}}),sample('bad',{opening:{n:20,score:105}})],now,1000);
 assert.equal(b.focus,'opening');
 assert.match(b.reason,/across 8 moves/);
 assert.doesNotMatch(b.reason,/across 28 moves/);
});
