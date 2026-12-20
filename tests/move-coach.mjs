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
