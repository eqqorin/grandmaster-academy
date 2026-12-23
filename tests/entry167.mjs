import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {parsePracticeMove,mountPracticeEntry} from '../practice-entry167.js';
test('accepts one legal SAN or coordinate move, without changing the board',()=>{
 const game=new Chess(),fen=game.fen();
 for(const input of ['Nf3',' g1f3 ','G1F3'])assert.equal(parsePracticeMove(game,input).lan,'g1f3');
 for(const input of ['',null,'e5','e2e5','e2e4q','e4+','e4#','e4 e5','e2-e4','1.e4','--','Nf3!','<script>'])assert.equal(parsePracticeMove(game,input),null,input);
 assert.equal(game.fen(),fen);assert.equal(game.history().length,0);
});
test('distinguishes pawns from bishops and requires disambiguation',()=>{
 const a=new Chess('4k3/8/8/8/8/2n5/1P1B4/4K3 w - - 0 1');
 assert.equal(parsePracticeMove(a,'Bxc3').lan,'d2c3');
 assert.equal(parsePracticeMove(a,'bxc3').lan,'b2c3');
 const b=new Chess('4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1');
 assert.equal(parsePracticeMove(b,'Nd2'),null);assert.equal(parsePracticeMove(b,'Nbd2').lan,'b1d2');
 assert.equal(parsePracticeMove(b,'Nfd2').lan,'f1d2');
});
test('special moves, checks and underpromotions are explicit',()=>{
 const castle=new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
 for(const input of ['O-O','0-0','o-o','e1g1'])assert.equal(parsePracticeMove(castle,input).lan,'e1g1');
 assert.equal(parsePracticeMove(castle,'0-0-0').lan,'e1c1');
 const ep=new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');
 assert.equal(parsePracticeMove(ep,'exd6').lan,'e5d6');
 const p=new Chess('8/k1P5/2K5/8/8/8/8/8 w - - 0 1');
 for(const input of ['c8','c7c8','c8=K','c8=R#'])assert.equal(parsePracticeMove(p,input),null);
 for(const input of ['c7c8r','c8=R'])assert.equal(parsePracticeMove(p,input).lan,'c7c8r');
 for(const input of ['c8=N+','c8=N'])assert.equal(parsePracticeMove(p,input).lan,'c7c8n');
 const g=new Chess();for(const m of ['f3','e5','g4'])g.move(m);
 assert.equal(parsePracticeMove(g,'Qh4#').lan,'d8h4');assert.equal(parsePracticeMove(g,'Qh4').lan,'d8h4');
 g.move('Qh4#');assert.equal(parsePracticeMove(g,'e4'),null);
});

test('older shells without the optional form still mount practice safely',()=>{
  for(const form of [null,{}, {closest:()=>null}])assert.doesNotThrow(()=>mountPracticeEntry({form})());
});
