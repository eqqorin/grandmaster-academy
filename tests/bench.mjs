import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { build, score } from "../table.js";
import { clock } from "../desk.js";
import { detect } from "../scan.js";
import { motif, accuracy } from "../training.js";
build();
assert.equal(score("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"), null);
assert.deepEqual(score("7k/5Q2/6K1/8/8/8/8/8 w - - 0 1"), {
  winner: "w",
  plies: 1,
});
assert.deepEqual(score("8/8/8/8/8/6k1/5q2/7K b - - 0 1"), {
  winner: "b",
  plies: 1,
});
assert.equal(score("8/8/8/8/8/k7/p7/K7 w - - 0 1"), null);
assert.equal(score("7k/P7/8/8/8/8/8/7K w - - 0 1").winner, "w");
// Independently check retrograde invariants with chess.js legal successor sets.
let checked = 0,
  seed = 4134;
function rng() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed >>> 26;
}
for (const type of ["q", "r", "p"])
  for (const side of ["w", "b"])
    for (let trial = 0; trial < 90; trial++) {
      const g = new Chess();
      g.clear();
      for (const [color, t] of [
        [side, "k"],
        [side === "w" ? "b" : "w", "k"],
        [side, type],
      ]) {
        const i = rng();
        g.put({ type: t, color }, "abcdefgh"[i % 8] + (1 + (i >> 3)));
      }
      if (g.board().flat().filter(Boolean).length !== 3) continue;
      const fen = g.fen().replace(" w ", trial % 2 ? " b " : " w ");
      if (type === "p" && /[pP]/.test(fen.split("/")[0] + fen.split("/")[7]))
        continue;
      const pos = new Chess(fen),
        op = pos.turn() === "w" ? "b" : "w";
      if (
        pos.isAttacked(
          pos
            .board()
            .flat()
            .find((x) => x?.color === op && x.type === "k").square,
          pos.turn(),
        )
      )
        continue;
      const moves = pos.moves({ verbose: true }).map((m) => score(m.after));
      const wins = moves.filter(Boolean).map((r) => r.plies);
      const expected = pos.isCheckmate()
        ? 0
        : pos.turn() === side
          ? wins.length
            ? 1 + Math.min(...wins)
            : null
          : wins.length && wins.length === moves.length
            ? 1 + Math.max(...wins)
            : null;
      assert.equal(score(fen)?.plies ?? null, expected, fen);
      checked++;
    }
assert(checked > 250);
let t = 0;
const c = clock(60, 2, () => t);
c.start();
t = 5234;
assert(!c.tap(1));
assert(c.tap(0));
assert.deepEqual(c.state().left, [56766, 60000]);
t += 6789;
c.pause();
t += 500000;
assert.equal(c.state().left[1], 53211);
c.start();
t += 53211;
assert.equal(c.tap(1), false);
assert(c.state().ended);
const px = new Uint8ClampedArray(320 * 320 * 4);
for (let i = 0; i < 320; i++)
  for (let j = 0; j < 320; j++) {
    const value =
      i > 9 && i < 32 && j > 9 && j < 32
        ? 20
        : (((i / 40) | 0) + ((j / 40) | 0)) % 2
          ? 110
          : 220;
    px.fill(value, (320 * i + j) * 4, (320 * i + j) * 4 + 3);
  }
const tiles = detect(px, 320, 320, [
  [0, 0],
  [320, 0],
  [320, 320],
  [0, 320],
]);
assert.equal(tiles[0].piece, "?");
assert(tiles.slice(1).every((t) => t.piece === "."));
assert.equal(accuracy([{ loss: 0 }]), 100);
assert(accuracy([{ loss: 4 }]) < 50);
assert.equal(
  motif({ fen: "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1", bestU: "f7g7" }),
  "Missed checkmate",
);
assert.equal(
  motif({ fen: "r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1", bestU: "b5c7" }),
  "Knight fork",
);
console.log(
  "PASS",
  checked,
  "independent three-man successor checks, clocks, scan, estimates, mate and fork detection",
);
