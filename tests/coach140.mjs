// node tests/coach140.mjs from the project root
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { legalPosition,analyze } from "../engine140.js";
import { spoken,describe,question,latestPosition,personalPlan } from "../coach140.js";

// Exercise the release WASM itself, with process I/O in place of Worker events.
globalThis.Worker=class {
  constructor(path){
    this.proc=spawn(process.execPath,[path],{stdio:["pipe","pipe","inherit"]});
    this.proc.stdin.on("error",()=>{});
    createInterface({input:this.proc.stdout}).on("line",data=>this.onmessage?.({data}));
  }
  postMessage(s){this.proc.stdin.write(s+"\n");}
  terminate(){this.proc.kill();}
};
const chess=new Chess(),start=chess.fen(),demo=latestPosition().fen;
for(const [q,expected] of [["What if I play Nf3?","try"],["e2-e4","try"],["What should I practice?","personal"],["Why was this a blunder?","played"],["why is Stockfish recommending this move?","best"],["What's the plan?","plan"],["Which opening suits my style?","openings"],["What's attacked?","threats"],["I need help","help"],["e5","illegal"]]){
  assert.equal(question(chess,q).type,expected,q);
}
assert.equal(question(chess,"e2 to e4").move,"e2e4");
assert.equal(question(chess,"What if I play Nf3?").move,"g1f3");
assert.equal(question(chess,"What if I capture instead?").type,"illegal");
assert.match(personalPlan({cards:[],games:[]}),/Review a completed game/);
assert.match(personalPlan({cards:[],games:[{all:{n:20},blunders:0,coach99:{capture:[5,2]}}]}),/2 of 5/);
assert.throws(()=>legalPosition("foo"));
assert.throws(()=>legalPosition("8/8/8/8/8/8/1k6/1K6 w - - 0 1"));
assert.throws(()=>legalPosition(start+"\nposition startpos"));
await assert.rejects(analyze(start,{move:"e2e6"}));
const controller=new AbortController();
const interrupted=analyze(start,{signal:controller.signal});
controller.abort();
await assert.rejects(interrupted,e=>e.name==="AbortError");
const top=await analyze(start),other=await analyze(start,{move:"f2f3"});
assert(top.score>other.score);
assert.equal(other.pv[0],"f2f3");
assert.equal(top.depth,12);
const best=await analyze(demo);
assert.equal(best.mate,1);
assert.equal(best.pv[0],"h5f7");
assert.match(describe(demo,best.pv).reason,/checkmates/);
const after=new Chess(demo);after.move(best.pv[0]);
assert.equal((await analyze(after.fen())).mate,0);
console.log("Coach checks passed against Stockfish 19 Lite",top,other,best);
assert.match(describe(demo,best.pv).reason,/bishop on c4 protects f7/);
assert.match(describe("8/4k3/8/8/3N3q/8/8/K7 w - - 0 1",["d4f5"]).reason,/knight fork/);
assert.equal(question(chess,"knight to f3").move,"g1f3");
assert.equal(question(chess,"What happens next?").type,"next");
globalThis.localStorage={getItem:key=>key==="gm84:a:memory85"?JSON.stringify([{turn:{fen:start,san:"f3"},day:1,all:{n:20,score:79},moves:"f2f3 e7e5"}]):null};
globalThis.academyLocalProfile="a";
assert.equal(latestPosition().played,"f3");
globalThis.academyLocalProfile="b";
assert.equal(latestPosition().played,undefined);

assert.equal(spoken("Nxf7+"),"knight takes F 7 check");
assert.equal(spoken("Qxf7#"),"queen takes F 7 checkmate");
assert.equal(spoken("O-O-O"),"castle queenside");
