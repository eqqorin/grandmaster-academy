import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {openingCoachPlan,openingSparringContext} from '../opening-coach182.js';
import {lessonList} from '../curriculum142.js';
const today=22008,initial=new Chess().fen();
function rec(id,side,san,score=80,day=today,fen=initial){
  const g=new Chess(fen),moves=san.split(' ').map(m=>g.move(m).lan).join(' ');
  const n=Math.max(1,g.history({verbose:true}).filter(m=>m.color===side).length);
  return {source:id,side,start:fen,moves,day,result:'1-0',all:{n,score:80},blunders:1,opening:{n:Math.min(6,n),score}};
}
test('black and white are separated and the most represented learned family links to its exact side lesson',()=>{
  const cards=[rec('a','b','e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6',60),rec('b','b','e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 Nd7',80),rec('c','w','c4 e5 Nc3 Nf6',95)];
  const p=openingCoachPlan(cards,today);
  assert.equal(p.lesson,'opening-7-b');assert.equal(p.side,'b');
  assert.match(p.text,/As Black: Caro-Kann Defense in 2 reviewed games · 70% opening move accuracy over 12 decisions/);
  assert.match(p.text,/As White: English Opening in 1 reviewed game · limited evidence/);
  assert.ok(lessonList.some(l=>l.id===p.lesson));
});
test('invalid, duplicated, future, old and custom-position reviews do not fabricate opening history',()=>{
  const a=rec('a','w','e4 e5 Nf3 Nc6 d4');
  const unrelated=rec('b','b','e4 e6 d4 d5');
  const invalid={...unrelated,source:'illegal',moves:'e2e4 e7e6 a1a1'};
  const g=new Chess();g.move('d4');
  const custom=rec('custom','b','d5 c4',80,today,g.fen());
  const p=openingCoachPlan([a,a,{...unrelated,day:today-90},{...unrelated,source:'future',day:today+1},invalid,custom],today);
  assert.equal(p.lesson,'opening-8-a');
  assert.match(p.text,/Scotch Game in 1 reviewed game · limited evidence/);
  assert.match(p.text,/As Black: no recognized reviewed opening/);
  assert.match(p.text,/not a measured opening weakness/);
});
test('empty reviews do not pretend to know the repertoire',()=>{
  const p=openingCoachPlan([],today);
  assert.equal(p.lesson,'opening-1-a');
  assert.match(p.text,/review more games to personalize/);
});
test('London move orders resolve to the same eligible lesson and the coach never recommends a missing ID',()=>{
  const p=openingCoachPlan([rec('a','w','d4 d5 Bf4 Nf6 e3'),rec('b','w','d4 Nf6 Bf4 d5 e3')],today);
  assert.equal(p.lesson,'opening-9-a');assert.equal(p.title,'London System');
  assert.ok(lessonList.some(l=>l.id===p.lesson));
});

test('unverified decision counts cannot inflate the reported opening accuracy',()=>{
  const a=rec('a','w','e4 c6',95),b=rec('b','w','e4 c6 d4 d5',20);
  const p=openingCoachPlan([{...a,all:{n:12,score:95},opening:{n:12,score:95}},{...b,all:{n:12,score:20},opening:{n:12,score:20}}],today);
  assert.equal(p.lesson,'opening-7-a');assert.match(p.text,/2 reviewed games · limited evidence/);
  assert.doesNotMatch(p.text,/opening move accuracy/);
});

test('legal transpositions map to the same model and repeated opponent replies are counted only from the same position',()=>{
  const cards=[
    rec('italian-a','w','e4 e5 Nf3 Nc6 Bc4 Nf6'),
    rec('italian-b','w','Nf3 Nc6 e4 e5 Bc4 Nf6'),
    rec('italian-c','w','e4 e5 Nf3 Nc6 Bc4 Bc5')
  ];
  const p=openingCoachPlan(cards,today);
  assert.equal(p.lesson,'opening-1-a');
  assert.match(p.text,/Italian Game in 3 reviewed games/);
  assert.match(p.text,/1 of these reviewed games reached the model position by a different move order/);
  assert.equal(p.reply.san,'Nf6');assert.equal(p.reply.uci,'g8f6');assert.equal(p.reply.count,2);assert.equal(p.reply.total,3);
  const end=new Chess();for(const m of 'e4 e5 Nf3 Nc6 Bc4 Nf6'.split(' '))end.move(m);
  assert.equal(new Chess(p.reply.fen).fen().split(' ').slice(0,4).join(' '),end.fen().split(' ').slice(0,4).join(' '));
});
test('a single opponent reply is not described as a recurring recommendation',()=>{
  const p=openingCoachPlan([rec('solo','w','e4 e5 Nf3 Nc6 Bc4 Nf6')],today);
  assert.equal(p.reply,null);
  assert.doesNotMatch(p.text,/Repeated opponent reply/);
});

test('sparring starts from the legal recorded reply with the player on move; sparse or invalid evidence is rejected',()=>{
  const plan=openingCoachPlan([rec('a','b','e4 c6 d4 d5 e5 Bf5'),rec('b','b','e4 c6 d4 d5 Nc3 dxe4')],today);
  const ctx=openingSparringContext(plan);
  assert(ctx);assert.equal(ctx.side,'b');assert.equal(ctx.san,'d4');
  const g=new Chess(ctx.fen);assert.equal(g.turn(),'b');assert.equal(g.get('d4').type,'p');
  assert(!g.isGameOver());assert(g.moves().includes('d5'));
  assert.equal(openingSparringContext({...plan,side:'w'}),null);
  assert.equal(openingSparringContext({...plan,reply:{...plan.reply,count:1}}),null);
  assert.equal(openingSparringContext({...plan,reply:{...plan.reply,fen:'bogus'}}),null);
  assert.equal(openingSparringContext({...plan,reply:null}),null);
});