import { Chess } from "../assets/chess.mjs";
import { courses } from "../courses.js";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";
const read = (n) => readFileSync(new URL("../" + n, import.meta.url), "utf8");
const lessons = vm.runInNewContext(
  read("openings.js").split("const $ =")[0] + ";lessons",
);
for (const l of lessons) {
  const g = new Chess();
  assert.equal(l.id, lessons.indexOf(l));
  for (const u of l.line) g.move(u);
}
for (const [, n, , f, l] of courses) {
  let g = new Chess(f || undefined);
  for (const x of l.split(" ")) assert.equal(g.move(x).san, x, n);
}
const problems = JSON.parse(read("assets/problems.json"));
for (const [id, f, m, , theme] of problems) {
  let g = new Chess(f);
  assert(m.length % 2);
  for (const x of m) g.move(x);
  if (theme.startsWith("mate")) assert(g.isCheckmate(), id);
}
let total = 0,
  codes = new Set();
for (const c of "abcde")
  for (const row of read("assets/" + c + ".tsv")
    .trim()
    .split(/\r?\n/)
    .slice(1)) {
    const [code, , pgn] = row.split("\t");
    let g = new Chess();
    g.loadPgn(pgn);
    assert(g.history().length);
    codes.add(code);
    total++;
  }
console.log({
  lessons: lessons.length,
  courses: courses.length,
  puzzles: problems.length,
  openings: total,
  codes: codes.size,
});
assert.equal(codes.size, 500);
assert.equal(total, 3865);
assert.equal(new Set(problems.map((p) => p[0])).size, 1395);
const warmups = vm.runInNewContext(
  "const puzzles = " +
    read("arena.js").split("const puzzles = ")[1].split("let ti =")[0] +
    ";puzzles",
);
assert.equal(warmups.length, 6);
for (const p of warmups) {
  const g = new Chess(p.fen);
  if (p.mate) assert(g.moves().some((m) => m.endsWith("#")));
  else {
    const m = g.move(p.target);
    if (p.n === "Knight fork")
      assert(g.isCheck() && g.attackers("h5", "w").includes("f6"));
    if (p.n === "Rook skewer") assert(g.isCheck());
    if (p.n === "Capture the queen") assert.equal(m.captured, "q");
  }
}
for (const [, fen] of read("index.html").matchAll(
  /value="([rnbqkpRNBQKP1-8/]+ [wb] [^"]*? \d+ \d+)"/g,
)) {
  const g = new Chess(fen);
  const side = g.turn() === "w" ? "b" : "w";
  assert(
    !g.isAttacked(
      g
        .board()
        .flat()
        .find((p) => p?.type === "k" && p.color === side).square,
      g.turn(),
    ),
  );
}
console.log("Six warmups and arena starting positions passed");
