import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { ideaFor } from "../move-coach.js";

function checkIdea(game, theme) {
  const fen = game.fen(), pgn = game.pgn();
  const example = ideaFor(game);
  assert.equal(game.fen(), fen);
  assert.equal(game.pgn(), pgn);
  if (!game.moves().length) return assert.equal(example, null);
  assert.match(example.question, theme);
  assert.ok(example.answer.startsWith(example.move.san));
  assert.ok(game.moves().includes(example.move.san));
}
for (const [fen, message] of [
  [undefined, /center/],
  ["7k/P7/8/8/8/8/8/7K w - - 0 1", /pawn/],
  ["4k3/8/8/8/8/8/8/4K2R w K - 0 1", /king/],
  ["4k3/8/8/8/8/8/8/4R1K1 b - - 0 1", /in check/],
  ["4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1", /valuable/],
  ["7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", null],
]) checkIdea(new Chess(fen), message);
const g = new Chess();
for (const move of ["f3", "e5", "g4"]) g.move(move);
checkIdea(g, /checkmate in one/);
assert.equal(ideaFor(g).move.san, "Qh4#");
g.move("Qh4#");
checkIdea(g, null);
console.log("PASS legal practice examples, both sides, no mutations or terminal moves");

// A plausible development move can lose on the next ply. Verify the move
// itself, the concrete counterexample and the absence of UI-game mutation.
for(const line of [
  ['e4','e5','Qh5','Nc6','Bc4'],
  ['e4','e5','Bc4','Nc6','Qf3'],
  ['a3','e5','e4','Qh4','Nc3','Bc5']
]){
  const position=new Chess();for(const san of line)position.move(san);
  const fen=position.fen(),history=position.history();
  const tip=ideaFor(position);
  assert.equal(position.fen(),fen);assert.deepEqual(position.history(),history);
  assert.match(tip.answer,/Qxf[27]#/);
  const example=new Chess(fen);example.move(tip.move);
  assert.equal(example.moves().some(m=>m.endsWith('#')),false);
  const refuted=tip.answer.match(/After ([^,]+), (White|Black) has (\S+#)\./);
  assert.ok(refuted);position.move(refuted[1]);position.move(refuted[3]);assert.ok(position.isCheckmate());
}
const rook=new Chess('8/k1P5/2K5/8/8/8/8/8 w - - 0 1');
const promo=ideaFor(rook);
assert.equal(promo.move.lan,'c7c8r');assert.match(promo.answer,/c8=Q draws by stalemate/);
rook.move(promo.move);assert.equal(rook.isGameOver(),false);
const drawn=new Chess();
for(const san of ['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8'])drawn.move(san);
assert.equal(ideaFor(drawn),null);
assert.equal(ideaFor(new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1')),null);
console.log('PASS mate-threat defenses, verified counterexamples, underpromotion and terminal draws');

// Ra8+ would draw for the third time, even though a stand-alone FEN cannot
// reveal that history. The winning player needs a non-repeating example.
for(const [fen,cycle,check] of [
  ['R3k3/8/8/8/8/8/8/4K3 b - - 1 1',['Kd7','Ra1','Ke8'],'Ra8+'],
  ['4k3/8/8/8/8/8/8/r3K3 w - - 1 1',['Kd2','Ra8','Ke1'],'Ra1+'],
]){
  const repetition=new Chess(fen);
  for(const san of [...cycle,check,...cycle])repetition.move(san);
  assert.equal(repetition.isGameOver(),false);
  const originalFen=repetition.fen(),originalPgn=repetition.pgn();
  // The identical placement without the history must not invent a draw.
  assert.equal(ideaFor(new Chess(originalFen)).move.san,check);
  repetition.move(check);assert(repetition.isThreefoldRepetition());repetition.undo();
  const repeatedIdea=ideaFor(repetition);
  assert.equal(repetition.fen(),originalFen);assert.equal(repetition.pgn(),originalPgn);
  assert.ok(repeatedIdea.answer.includes(check+' would draw by threefold repetition'));
  repetition.move(repeatedIdea.move.lan);assert(!repetition.isThreefoldRepetition());
}
console.log('PASS practice coach preserves the winning position instead of recommending a threefold draw');

