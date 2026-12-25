import {Chess} from "./assets/chess.mjs";
import {motifs,annotated,book,moments,ending,explain} from "./review-story.mjs";
import assert from "node:assert/strict";
const g=new Chess();
g.loadPgn('[Result "0-1"]\n\n1. f3 {[%clk 0:00:25]} e5 2. g4 Qh4# 0-1');
const rows=g.history({verbose:true}).map((m,i)=>({
 fen:m.before,side:m.color,turn:1+(i>>1),number:i%2?"...":".",san:m.san,played:m.lan,bestU:m.lan,best:m.san,
 line:[m.san],label:"Best",before:0,after:0,afterText:i===3?"0–1":"+0.12",beforeText:"0.00"
}));
Object.assign(rows[2],{after:-99,afterText:"−M1",loss:99,needsReview:true,label:"Blunder",bestU:"e2e4",best:"e4",line:["e4","Nc6"],refutation:"d8h4"});
const pgn=annotated(rows,g.getHeaders(),Object.fromEntries(g.getComments().map(x=>[x.fen,x.comment])),12);
const check=new Chess();check.loadPgn(pgn);
assert.deepEqual(check.history(),g.history());
assert.equal(check.getHeaders().Result,"0-1");
assert.match(pgn,/\[%clk 0:00:25\]/);
assert.match(pgn,/\[%eval #-1,12\]/);
assert.match(explain(rows[2]),/Qh4#.*checkmate/);
assert.equal(moments([...rows,{...rows[2],before:12,after:90}])[0].i,2);
const info=book(rows,[{name:"Test",eco:"A00",pgn:"1. f3"},{name:"Other",eco:"A00",pgn:"1. f3 e5 2. e4"}]);
assert.equal(info.match,2);assert.equal(info.name,"A00 · Test");assert(info.next.has("e4"));
assert.equal(ending(rows[0]),"");
const fen="8/8/5k2/8/4P3/8/4K3/8 b - - 0 43";
assert.equal(ending({fen}),"king and pawn ending");
const single={...rows[1],fen,turn:43,played:"f6g6",bestU:"f6g6",san:"Kg6",line:["Kg6"]};
const custom=annotated([single],{}, {},8);
check.loadPgn(custom);assert.equal(check.history()[0],"Kg6");assert.match(custom,/43\.\.\./);
assert.match(motifs("3k4/8/5n2/8/8/8/8/2B1K3 w - - 0 1","c1g5").join(" "),/pinned/); 
assert.match(motifs("r3k3/8/8/3N4/8/8/8/R3K3 w - - 0 1","d5c7").join(" "),/fork/);
const sample=new Chess("rnbqkb1r/ppp2ppp/3p4/4p3/2B1n3/5N2/PPPP1PPP/RNBQ1RK1 w kq - 0 5");
const lesson=explain({fen:sample.fen(),played:"f3e5",san:"Nxe5",bestU:"f1e1",refutation:"d6e5"});
assert.match(lesson,/dxe5.*knight on e5.*Re1.*attacks the knight on e4/);
console.log("Review story tests passed");