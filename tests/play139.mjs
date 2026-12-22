// Run with node --test tests/play139.mjs. No network or player data required.
import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { choosePracticeMove } from "../practice-bot139.js";

// Compare the worker to the previous full legal-reply calculation. Each
// candidate gets identical jitter so ties resolve in move-generation order.
const points = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function reference(game) {
  return game.moves({ verbose: true }).map(move => {
    game.move(move);
    const check = game.isCheck(), mate = game.isCheckmate();
    const taken = points[move.captured] || 0;
    const loss = Math.max(0, ...game.moves({ verbose: true }).map(m => points[m.captured] || 0));
    game.undo();
    const center = 7 - Math.abs(move.to.charCodeAt(0) - 100.5) - Math.abs(Number(move.to[1]) - 4.5);
    const bonus = {
      basic: 0,
      raider: (check ? 1.8 : 0) + taken * .4,
      guardian: (move.san.includes("O-O") ? 2 : 0) + (taken ? .4 : 0),
      strategist: center * .12 + ("nb".includes(move.piece) ? .35 : 0),
      trickster: (move.piece === "n" ? .6 : 0) + (check ? 1 : 0)
    };
    const base = taken + (move.promotion ? 8 : 0) - loss + .05;
    return { move, score: style => mate ? 100 : base + bonus[style] };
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
