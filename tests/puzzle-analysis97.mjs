// node tests/puzzle-analysis97.mjs
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";
import {analyzePuzzle97,analysisSteps97,engineLine97} from "../puzzle-analysis97.js";

const fen = "4r1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1";
const puzzle = Object.freeze({fen,moves:Object.freeze(["e8e1"]),title:"Black back rank"});
const steps = analysisSteps97(puzzle);
assert.equal(steps.length,2);
assert.equal(steps[1].label,"1… Re1#");
assert.ok(steps[1].over);
assert.equal(puzzle.fen,fen);
assert.throws(()=>analysisSteps97({fen,moves:["a8a4"]}));
assert.throws(()=>analysisSteps97({fen,moves:[]}));
assert.throws(()=>analysisSteps97({fen,moves:["e8e1","g1h1"]}));
const sample=JSON.parse(readFileSync(new URL("../assets/problems.json",import.meta.url),"utf8"));
for (const [,start,line] of sample) {
  const frames = analysisSteps97({fen:start,moves:line});
  assert.equal(frames.length,line.length+1);
}
const start = new Chess().fen();
assert.deepEqual(engineLine97(fen,"e8e1","info depth 12 score mate 1 pv e8e1"),{
  line:"1… Re1#",evaluation:"Black mates in 1"});
assert.deepEqual(engineLine97(start,"e2e4","info depth 12 score cp 38 pv e2e4 e7e5 g1f3"),{
  line:"1. e4 e5 2. Nf3",evaluation:"White evaluation +0.38"});
assert.equal(engineLine97(fen,"e8e1","info depth 12 score cp 95 pv e8e1").evaluation,"White evaluation -0.95");
assert.throws(()=>engineLine97(fen,"e8a1",""));
assert.equal(engineLine97(fen,"e8e1","info score cp 0 pv e8e2").evaluation,"");

// A minimal local DOM and worker exercise cancellation, not chess strength.
class Node {
  children=[];dataset={};classList={add(){}};
  append(c){this.children.push(c)}
  replaceChildren(){this.children=[];this.textContent=""}
  setAttribute(name,value){this[name]=value}
  remove(){this.removed=true}
  focus(){}
  showModal(){this.open=true}
  close(){this.open=false}
  find(id){return this.id===id ? this : this.children.map(x=>x.find(id)).find(Boolean)}
}
const page = new Node();
const workers=[];
globalThis.document={body:page,createElement:()=>new Node()};
globalThis.window=Object.assign(new EventTarget(),{academyPiece:()=>new Node(),inMatch:true});
globalThis.Worker=class {
  constructor(url){assert.ok(url.pathname.endsWith("/assets/sf19/stockfish-19-lite-single.js"));workers.push(this)}
  send(data){this.onmessage({data})}
  postMessage(text){this.last=text}
  terminate(){this.stopped=true}
};
assert.equal(analyzePuzzle97(puzzle),false);
window.inMatch=false;
assert.equal(analyzePuzzle97(puzzle),true);
const get=id=>page.find(id);
assert.equal(get("pa97board").children[0].dataset.square,"h1");
assert.equal(workers.length,0);
get("pa97engine").onclick();
const w=workers[0];
assert.equal(w.last,"uci");
w.send("uciok");w.send("readyok");assert.equal(w.last,"go depth 12");
get("pa97next").onclick();
assert.equal(w.stopped,true);
assert.equal(get("pa97engine").disabled,true);
w.send("bestmove e8e1");
assert.equal(get("pa97step").textContent,"1 / 1");
get("pa97prev").onclick();
get("pa97engine").onclick();
workers[1].send("info depth 12 score mate 1 pv e8e1");
workers[1].send("bestmove e8e1");
assert.equal(get("pa97status").children[0].textContent,"Black mates in 1");
get("pa97close").onclick();
assert.ok(get("pa97").removed);
assert.ok(analyzePuzzle97(puzzle));
page.children.at(-1).find("pa97engine").onclick();
window.dispatchEvent(new Event("liveStart"));
assert.ok(page.children.at(-1).removed && workers.at(-1).stopped);
console.log("Puzzle analysis passed "+sample.length+" solutions, notation, evaluation, step controls, worker cancellation and live-play guards.");
