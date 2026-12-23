// Run with node --test tests/play139.mjs. No network or player data required.
import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { choosePracticeMove } from "../practice-bot139.js";
import {practiceSnapshot,uciPosition,restorePractice} from '../practice-history177.js';

// Compare the worker to the independent verbose legal-reply calculation. Each
// candidate gets identical jitter so ties resolve in move-generation order.
const points = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function reference(game) {
  const balance = game.board().flat().filter(Boolean).reduce((n,p)=>n+(p.color===game.turn()?1:-1)*points[p.type],0);
  return game.moves({ verbose: true }).map(move => {
    game.move(move);
    const check = game.isCheck(), mate = game.isCheckmate();
    const taken = points[move.captured] || 0;
    const draw=game.isDraw(), replies=game.moves({verbose:true});
    const unsafe=replies.some(m=>m.san.endsWith('#'));
    const loss=Math.max(0,...replies.map(m=>(points[m.captured]||0)+(m.promotion?points[m.promotion]-1:0)));
    game.undo();
    const center = 7 - Math.abs(move.to.charCodeAt(0) - 100.5) - Math.abs(Number(move.to[1]) - 4.5);
    const bonus = {
      basic: 0,
      raider: (check ? 1.8 : 0) + taken * .4,
      guardian: (move.san.includes("O-O") ? 2 : 0) + (taken ? .4 : 0),
      strategist: center * .12 + ("nb".includes(move.piece) ? .35 : 0),
      trickster: (move.piece === "n" ? .6 : 0) + (check ? 1 : 0)
    };
    const base = taken + (move.promotion ? points[move.promotion]-1 : 0) - loss + .05;
    return { move, score: style => mate ? 100 : draw ? -balance : unsafe ? -1000 : base + bonus[style] };
  });
}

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
    const fen = game.fen(), candidates = reference(game);
    for (const style of ["basic", "raider", "guardian", "strategist", "trickster"]) {
      const [best] = [...candidates].sort((a, b) => b.score(style) - a.score(style));
      assert.equal(choosePracticeMove(fen, style, () => .5), best?.move.lan ?? null, style);
    }
  });
}

const styles=[null,'raider','guardian','strategist','trickster'];
test('defends available mate threats for both sides without forcing one personality',()=>{
  for(const line of [
    ['e4','e5','Qh5','Nc6','Bc4'], ['e4','e5','Bc4','Nc6','Qf3'],
    ['e4','e5','Bc4','b6','Qh5'], ['a3','e5','e4','Qh4','Nc3','Bc5']
  ]){
    const game=new Chess();
    for(const san of line)game.move(san);
    const fen=game.fen();
    const replies=game.moves({verbose:true}).map(m=>new Chess(m.after).moves().some(reply=>reply.endsWith('#')));
    assert(replies.includes(true)&&replies.includes(false));
    for(const style of styles)for(const noise of [0,.5,.9999]){
      const m=game.move(choosePracticeMove(fen,style,()=>noise));
      assert(!game.moves().some(reply=>reply.endsWith('#')),String(style)+' '+m.san);
      game.undo();
    }
  }
  assert(new Set(styles.map(style=>choosePracticeMove(new Chess().fen(),style,()=>.5))).size>=2);
});
test('chooses rook when a queen stalemates and either minor draws immediately',()=>{
  const game=new Chess('8/k1P5/2K5/8/8/8/8/8 w - - 0 1');
  game.move('c8=Q');assert(game.isStalemate());game.undo();
  for(const style of styles)assert.equal(choosePracticeMove(game.fen(),style,()=>0),'c7c8r');
});
test('promotes with check instead of allowing a rival promotion and stops on a drawn board',()=>{
  for(const style of styles){
    assert.equal(choosePracticeMove("4k3/1P6/8/8/8/8/6p1/4K3 w - - 0 1",style,()=>.5),"b7b8q");
    assert.equal(choosePracticeMove("4k3/8/8/8/8/8/8/4K3 w - - 0 1",style),null);
    assert.equal(choosePracticeMove("4k3/8/8/8/8/8/8/R3K3 w - - 100 65",style),null);
  }
});
test('practice engine command and fallback retain exact repetition history on both sides',()=>{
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
    for(const style of styles){
      const reply=choosePracticeMove(fen,style,()=>.5,snapshot);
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

