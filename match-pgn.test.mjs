import test from "node:test";
import assert from "node:assert/strict";
import {parsePGN,generatePGN,playVariation,sequence} from "./match-pgn.mjs";

test("nested alternatives resume the correct position and retain comments",()=>{
  const tree=parsePGN('[Event "A \\"test\\""]\n1.e4! e5 (1...c5 $1 {Sicilian} 2.Nf3 (2.d4 cxd4)) (1...e6) 2.Nf3 Nc6 *');
  const e4=tree.root.children[0];
  assert.deepEqual(e4.children.map(n=>n.move.san),["e5","c5","e6"]);
  assert.equal(tree.end.fen,parsePGN("1.e4 e5 2.Nf3 Nc6 *").end.fen);
  const snapshot=t=>Array.from(sequence(t.root.children[0]),n=>n.fen?[n.fen,n.notes]:n);
  const copy=parsePGN(generatePGN(tree));
  assert.deepEqual(snapshot(copy),snapshot(tree));
  assert.deepEqual(copy.tags.get("Event"),'A "test"');
});
test("legal analysis moves preserve the recorded line",()=>{
  const t=parsePGN("1.e4 e5 2.Nf3 *");
  const branch=playVariation(t.root,"d4");
  assert.equal(playVariation(t.root,"d4"),branch);
  assert.throws(()=>playVariation(branch,"e4"));
  assert.equal(parsePGN(generatePGN(t)).end.fen,t.end.fen);
});
test("black FEN start, promotion and check",()=>{
  const t=parsePGN('[SetUp "1"]\n[FEN "7k/8/8/8/8/8/p7/7K b - - 0 31"]\n31...a1=Q+ *');
  assert.equal(t.end.label,"31... a1=Q+");
  assert.equal(parsePGN(generatePGN(t)).end.fen,t.end.fen);
});
test("castling, en passant and mate",()=>{
  for(const game of ["1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O *","1.e4 a6 2.e5 d5 3.exd6 *","1.f3 e5 2.g4 Qh4# 0-1"]){
    const t=parsePGN(game);
    assert.equal(parsePGN(generatePGN(t)).end.fen,t.end.fen);
  }
});
test("reject invalid branches, illegal moves and mixed games",()=>{
  for(const bad of ["1.e4 (1.e5)","1.e4 (1.d4","1.e4 )","1.e4 ()","1.e4 * 1.d4 *",'[Result "1-0"]\n0-1'])
    assert.throws(()=>parsePGN(bad));
});