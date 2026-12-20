import { Chess } from "../assets/chess.mjs";
import { books } from "../books.js";
import { bank } from "../puzzle/bank.js";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
assert.equal(
  execFileSync("node", ["tools/puzzle-bank.mjs"], { encoding: "utf8" }),
  readFileSync("puzzle/bank.js", "utf8"),
);
assert.equal(new Set(bank.map((r) => r[0])).size, 116);
for (const [id, fen] of bank) {
  const g = new Chess(fen);
  assert.ok(!g.isGameOver());
  assert.ok(
    g.moves().some((m) => m.endsWith("#")),
    id,
  );
}
let total = 0,
  count = 0;
for (const b of books) {
  const game = new Chess();
  const moves = b.line.split(" ");
  for (const [i, title, question, hint, description] of b.chapters) {
    assert(moves[i] && title && question && hint && description);
    count++;
  }
  for (const san of moves) {
    assert.equal(game.move(san).san, san);
    total++;
  }
  assert.equal(game.isCheckmate(), b.key !== "rook");
}
console.log(
  "PASS",
  total,
  "historical plies,",
  count,
  "study checkpoints and",
  bank.length,
  "mate puzzles",
);
