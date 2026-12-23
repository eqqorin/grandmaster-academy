import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {inspectPractice,parsePracticeMove,mountPracticeEntry} from '../practice-entry167.js';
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

test('board queries give color, squares, legal moves and last move without moving',()=>{
 const g=new Chess();
 for(const input of ['','Nf3','e4','g1f3','Bxc3'])assert.equal(inspectPractice(g,input),null);
 assert.match(inspectPractice(g,'?'),/\?white/);
 assert.match(inspectPractice(g,'?g1'),/White knight on g1.*f3.*h3|White knight on g1.*h3.*f3/);
 assert.match(inspectPractice(g,' ?WHITE '),/king on e1.*knights on b1, g1.*pawns on a2/);
 assert.match(inspectPractice(g,'?black'),/queen on d8/);
 assert.equal(inspectPractice(g,'?e4'),'e4 is empty. White to move.');
 assert.match(inspectPractice(g,'?last'),/No moves yet/);
 assert.match(inspectPractice(g,'?a1'),/No legal moves/);
 assert.match(inspectPractice(g,'?a7'),/Black pawn on a7. White to move/);
 assert.equal(g.history().length,0);
 g.move('e4');const fen=g.fen();
 assert.match(inspectPractice(g,'?last'),/White pawn from e2 to e4.*Black to move/);
 assert.equal(inspectPractice(g,'?turn'),'Black to move.');
 assert.equal(g.fen(),fen);assert.deepEqual(g.history(),['e4']);
});
test('board reader calls out castling, en passant, checks, promotions and pinned pieces',()=>{
 const c=new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
 assert.match(inspectPractice(c,'?e1'),/castle kingside/);
 assert.match(inspectPractice(c,'?e1'),/castle queenside/);
 c.move('O-O-O');assert.match(inspectPractice(c,'?last'),/White castled queenside/);
 const ep=new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2');
 assert.match(inspectPractice(ep,'?e5'),/capture on d6 en passant/);
 ep.move('exd6');assert.match(inspectPractice(ep,'?last'),/captured a pawn on d6 en passant/);
 const p=new Chess('8/k1P5/2K5/8/8/8/8/8 w - - 0 1');
 assert.match(inspectPractice(p,'?c7'),/promote to knight check/);
 const pin=new Chess('k3r3/8/8/8/8/8/4N3/4K3 w - - 0 1');
 assert.match(inspectPractice(pin,'?e2'),/No legal moves/);
 const check=new Chess('k3r3/8/8/8/8/8/8/4K3 w - - 0 1');
 assert.match(inspectPractice(check,'?turn'),/In check/);
});

test('late opening event preserves a fast first move, but never carries it over to another ply',()=>{
 const game=new Chess();
 let toggle;
 const panel={open:false,addEventListener:(event,fn)=>{if(event==='toggle')toggle=fn}};
 const field={value:'',removeAttribute(){},addEventListener(){}};
 const form={closest:()=>panel,addEventListener(){}};
 const sync=mountPracticeEntry({field,form,status:{},button:{},state:()=>({game,ply:game.history().length})});
 panel.open=true;field.value='e4';toggle();assert.equal(field.value,'e4');
 game.move('e4');sync();assert.equal(field.value,'');
 field.value='e5';panel.open=false;toggle();assert.equal(field.value,'');
});
