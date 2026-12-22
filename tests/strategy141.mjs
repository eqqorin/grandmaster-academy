// node --test tests/strategy141.mjs tests/coach140.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { legalPosition } from "../engine140.js";
import { question,latestPosition } from "../coach140.js";
import { strategy,lineInsight } from "../strategy141.js";

const ask=(g,q,pv=[])=>strategy(g,question(g,q),pv);
const start=()=>new Chess();
test("natural questions distinguish board topics, move trials and profile requests",()=>{
  const g=start();
  for(const [q,focus] of [
    ["Who controls the centre?","center"],["Any weak pawns?","pawns"],["Pawn structure","pawns"],
    ["Can I improve piece activity?","activity"],["Should I trade my bishop?","trade"],
    ["Is my king safe?","safety"],["What about their king safety?","safety"],["What about the endgame?","endgame"],
    ["Who attacks e4?","square"],["Is f7 defended?","square"]
  ])assert.equal(question(g,q).focus,focus,q);
  assert.equal(question(g,"What if I play e4 to control the center?").move,"e2e4");
  assert.equal(question(g,"Should I develop my knight to f3?").move,"g1f3");
  assert.equal(question(g,"What should I practice in my endgames?").type,"personal");
  assert.equal(question(g,"Which pieces are under attack?").type,"threats");
});
test("square coverage counts both colors and provides orientation-independent board marks",()=>{
  const g=start();
  for(const san of ["e4","d5","Nc3"])g.move(san);
  const note=ask(g,"Is e4 defended?");
  assert.deepEqual(note.marks,["e4","c3","d5"]);
  assert.match(note.text,/White pawn.*White covers it from c3.*Black covers it from d5/);
  assert.match(ask(g,"Who controls the center?").text,/Both sides cover e4/);
});
test("shelter, hostile pressure and castling legality are local to the relevant king",()=>{
  const g=legalPosition("4k3/8/8/8/2b5/8/5PPP/4K2R w K - 0 1");
  assert.match(ask(g,"King safety").text,/White king on e1.*f2.*Black covers e2, f1/);
  assert.doesNotMatch(ask(g,"King safety").text,/Castling is legal/);
  assert.match(ask(g,"How safe is their king?").text,/Black king on e8/);
  const allowed=legalPosition("4k3/8/8/8/8/8/5PPP/4K2R w K - 0 1");
  assert.match(ask(allowed,"King safety").text,/Castling is legal with O-O/);
  assert.match(ask(allowed,"Should I trade?").text,/White is about 8 points ahead/);
});
test("pawn calculations account for color, blockers, doubled pawns and legal breaks",()=>{
  const g=legalPosition("4k3/8/8/8/8/3p4/3R4/4K3 b - - 0 1");
  assert.match(ask(g,"endgame").text,/Black has a passed pawn on d3, 2 ranks from d1.*White rook on d2 blocks/);
  const h=legalPosition("4k3/pp6/8/8/8/P7/P7/4K3 w - - 0 1");
  assert.match(ask(h,"pawn structure").text,/doubled pawns on a3, a2.*isolated/);
  const opening=start();
  for(const san of ["d4","d5"])opening.move(san);
  const note=ask(opening,"Which pawn break?");
  assert.match(note.text,/c4 challenges d5/);
  assert.ok(opening.moves().includes("c4"));
});
test("explain changes in the engine line, including passed pawns, outposts and open files",()=>{
  assert.match(lineInsight(start(),["e2e4"]),/bishop on f1.*e2 to d3/);
  const capture=legalPosition("7k/8/3p4/2P5/8/8/8/4K3 w - - 0 1");
  assert.match(lineInsight(capture,["c5d6"]),/creates a passed pawn on d6/);
  const knight=legalPosition("7k/8/8/8/2P5/2N5/8/4K3 w - - 0 1");
  assert.match(ask(knight,"Where is a knight outpost?").text,/potential outpost on d5.*pawn on c4.*Test Nd5 from c3/);
  assert.match(lineInsight(knight,["c3d5"]),/occupies an outpost.*d5/);
  const rook=legalPosition("7k/8/8/8/8/8/8/R3K3 w - - 0 1");
  assert.match(lineInsight(rook,["a1d1"]),/open d-file/);
  const counter=legalPosition("7k/2p5/8/8/2P5/2N5/8/4K3 w - - 0 1");
  assert.doesNotMatch(ask(counter,"Are there weak squares?").text,/potential outpost on d5/);
  assert.doesNotMatch(lineInsight(counter,["c3d5"]),/outpost/);
});
test("urgent tactics take priority over long-term plans",()=>{
  const g=legalPosition(latestPosition().fen);
  assert.match(ask(g,"What's the plan?",["h5f7"]).text,/^Mate comes first · Qxf7#/);
  const check=legalPosition("k3r3/8/8/8/8/8/8/4K3 w - - 0 1");
  assert.match(ask(check,"How safe is my king?").text,/^Answer the check first/);
});
test("strategy and line explanations preserve board, history and side to move",()=>{
  const g=start();
  for(const san of ["e4","e5","Bc4","Nc6","Nf3","Nf6","O-O","Bc5","d3","d6"]){
    g.move(san);
    const initial=[g.fen(),g.history()];
    const pv=g.moves({verbose:true}).slice(0,1).map(m=>m.lan);
    for(const focus of [undefined,"center","activity","endgame","trade","pawns","safety"]){
      const {text,marks}=strategy(g,{focus},pv);
      assert.ok(text.length>15 && !/undefined|NaN/.test(text),text);
      assert.ok(marks.length<=5 && marks.every(s=>/^[a-h][1-8]$/.test(s)));
    }
    lineInsight(g,pv);
    assert.deepEqual([g.fen(),g.history()],initial);
  }
});
