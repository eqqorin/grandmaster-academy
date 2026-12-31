// Run with node --test tests/play139.mjs. No network or player data required.
import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { choosePracticeMove } from "./crownforge-practice.mjs";
import {practiceSnapshot,uciPosition,restorePractice} from '../practice-history177.js';

for (const [name, position] of Object.entries({
  initial: [],
  mate: ["f3", "e5", "g4"],
  middlegame: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6"],
  castling: "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1",
  promotion: "4k3/1P6/8/8/8/8/6p1/4K3 w - - 0 1",
  enPassant: "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2",
  enPassantReply: "4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1",
  scholar: ["e4","e5","Qh5","Nc6","Bc4"],
  counterPromotion: "8/k1P5/2K5/8/8/8/8/8 w - - 0 1",
  stalemate: "k7/8/1QK5/8/8/8/8/8 b - - 0 1"
})) {
  test("Practice replies for " + name, () => {
    const game = new Chess(typeof position === "string" ? position : undefined);
    if (Array.isArray(position)) for (const move of position) game.move(move);
    const reply = choosePracticeMove(game.fen());
    if (game.isGameOver()) assert.equal(reply,null);
    else {
      assert(game.move(reply));
      if (name==='mate') assert(game.isCheckmate());
    }
  });
}

test('defends available mate threats for both sides',()=>{
  for(const line of [
    ['e4','e5','Qh5','Nc6','Bc4'], ['e4','e5','Bc4','Nc6','Qf3'],
    ['e4','e5','Bc4','b6','Qh5'], ['a3','e5','e4','Qh4','Nc3','Bc5']
  ]){
    const game=new Chess();
    for(const san of line)game.move(san);
    const fen=game.fen();
    const replies=game.moves({verbose:true}).map(m=>new Chess(m.after).moves().some(reply=>reply.endsWith('#')));
    assert(replies.includes(true)&&replies.includes(false));
    game.move(choosePracticeMove(fen));
    assert(!game.moves().some(reply=>reply.endsWith('#')));
  }
});
test('chooses rook when a queen stalemates and either minor draws immediately',()=>{
  const game=new Chess('8/k1P5/2K5/8/8/8/8/8 w - - 0 1');
  game.move('c8=Q');assert(game.isStalemate());game.undo();
  assert.equal(choosePracticeMove(game.fen()),'c7c8r');
});
test('promotes with check instead of allowing a rival promotion and stops on a drawn board',()=>{
  {
    assert.equal(choosePracticeMove("4k3/1P6/8/8/8/8/6p1/4K3 w - - 0 1"),"b7b8q");
    assert.equal(choosePracticeMove("4k3/8/8/8/8/8/8/4K3 w - - 0 1" ),null);
    assert.equal(choosePracticeMove("4k3/8/8/8/8/8/8/R3K3 w - - 100 65" ),null);
  }
});
test('practice engine command and search retain exact repetition history on both sides',()=>{
  for(const [start,cycle,check] of [
    ['R3k3/8/8/8/8/8/8/4K3 b - - 1 1',['Kd7','Ra1','Ke8'],'Ra8+'],
    ['4k3/8/8/8/8/8/8/r3K3 w - - 1 1',['Kd2','Ra8','Ke1'],'Ra1+'],
  ]){
    const g=new Chess(start);
    const played=[...cycle,check,...cycle].map(s=>g.move(s));
    const fen=g.fen(),pgn=g.pgn(),snapshot=practiceSnapshot(fen,played);
    assert.equal(uciPosition(snapshot),'position fen '+start+' moves '+played.map(m=>m.lan).join(' '));
    assert.equal(restorePractice(Chess,snapshot).pgn(),pgn);
    const repeat=g.move(check).lan;assert(g.isThreefoldRepetition());g.undo();
    {
      const reply=choosePracticeMove(fen,snapshot);
      assert.notEqual(reply,repeat);assert(g.moves({verbose:true}).some(m=>m.lan===reply));
    }
    assert.equal(g.fen(),fen);assert.equal(g.pgn(),pgn);
    assert.throws(()=>practiceSnapshot(fen,played.slice(1,-1)),/history/);
    assert.throws(()=>restorePractice(Chess,{...snapshot,fen:start}),/history/);
    assert.equal(uciPosition(practiceSnapshot(fen,[])),'position fen '+fen);
  }
});
test('custom positions, castling, en passant, underpromotion and undo retain exact UCI moves',()=>{
  for(const [fen,line,expected] of [
    ['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',['O-O','O-O-O'],['e1g1','e8c8']],
    ['4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2',['exd6'],['e5d6']],
    ['4k3/P7/8/8/8/8/8/4K3 w - - 0 1',['a8=N'],['a7a8n']],
  ]){
    const g=new Chess(fen),played=line.map(s=>g.move(s));
    let snapshot=practiceSnapshot(g.fen(),played);
    assert.deepEqual(snapshot.moves,expected);
    assert.equal(restorePractice(Chess,snapshot).fen(),g.fen());
    g.undo();played.pop();snapshot=practiceSnapshot(g.fen(),played);
    assert.deepEqual(snapshot.moves,expected.slice(0,-1));
    assert.equal(restorePractice(Chess,snapshot).fen(),g.fen());
  }
});

