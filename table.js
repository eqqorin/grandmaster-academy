// Exact three-man retrograde solver. Strong side is normalized to White.
// Unknown states after propagation are draws. The clock and repetition are excluded.
const stride = 1 << 19,
  size = 3 * stride,
  unknown = 255;
const key = (t, p, w, b, def) =>
  t * stride + (p << 13) + (w << 7) + (b << 1) + def;
const king = Array.from({ length: 64 }, (_, i) =>
  Array.from({ length: 64 }, (_, j) => j).filter(
    (j) =>
      Math.max(Math.abs((i % 8) - (j % 8)), Math.abs((i >> 3) - (j >> 3))) ===
      1,
  ),
);
const rays = king.map((steps, i) =>
  steps.map((j) => {
    const dx = (j % 8) - (i % 8),
      dy = (j >> 3) - (i >> 3),
      line = [];
    for (
      let x = j % 8, y = j >> 3;
      x >= 0 && x < 8 && y >= 0 && y < 8;
      x += dx, y += dy
    )
      line.push(y * 8 + x);
    return { line, straight: dx * dy === 0 };
  }),
);
function check(t, p, w, b) {
  const x = (b % 8) - (p % 8),
    y = (b >> 3) - (p >> 3);
  if (t === 2) return y === 1 && Math.abs(x) === 1;
  if (x && y && (t === 1 || Math.abs(x) !== Math.abs(y))) return false;
  const step = Math.sign(x) + 8 * Math.sign(y);
  for (let j = p + step; j !== b; j += step) if (j === w) return false;
  return true;
}
let dist;
export function build() {
  if (dist) return dist;
  dist = new Uint8Array(size).fill(unknown);
  const moves = new Uint8Array(size),
    queue = new Uint32Array(size);
  let read = 0,
    end = 0;
  for (let t = 0; t < 3; t++)
    for (let p = t === 2 ? 8 : 0; p < (t === 2 ? 56 : 64); p++)
      for (let w = 0; w < 64; w++)
        if (w !== p)
          for (let b = 0; b < 64; b++) {
            if (w === b || p === b || king[w].includes(b)) continue;
            const def = key(t, p, w, b, 1);
            let n = 0;
            for (const q of king[b])
              if (
                q !== w &&
                !king[w].includes(q) &&
                (q === p || !check(t, p, w, q))
              )
                n++;
            moves[def] = n;
            if (check(t, p, w, b)) {
              if (!n) {
                dist[def] = 0;
                queue[end++] = def;
              }
            } else moves[def - 1] = 1;
          }
  function visit(index, d) {
    if (dist[index] === unknown && moves[index] && !--moves[index]) {
      dist[index] = d;
      queue[end++] = index;
    }
  }
  while (read < end) {
    const i = queue[read++],
      d = dist[i] + 1,
      p = (i >> 13) & 63,
      w = (i >> 7) & 63,
      b = (i >> 1) & 63,
      t = i >> 19;
    if (!(i & 1)) {
      for (const prev of king[b]) visit(key(t, p, w, prev, 1), d);
      continue;
    }
    for (const prev of king[w]) visit(key(t, p, prev, b, 0), d);
    if (t < 2)
      for (const { straight, line } of rays[p]) {
        if (t === 1 && !straight) continue;
        for (const prev of line) {
          if (prev === w || prev === b) break;
          visit(key(t, prev, w, b, 0), d);
        }
      }
    if ((t === 2 && p >= 16) || (t < 2 && p >= 56)) {
      visit(key(2, p - 8, w, b, 0), d);
      if (t === 2 && p >> 3 === 3 && p - 8 !== w && p - 8 !== b)
        visit(key(2, p - 16, w, b, 0), d);
    }
  }
  return dist;
}
export function score(fen) {
  const [layout, turn] = fen.split(" ");
  const squares = layout
    .replaceAll("/", "")
    .replace(/[1-8]/g, (c) => ".".repeat(Number(c)));
  const man = squares.match(/[^kK.]/)?.[0];
  if (!man || /[nNbB]/.test(man)) return null;
  const white = man === man.toUpperCase(),
    mask = white ? 56 : 0;
  const idx = key(
    "qrp".indexOf(man.toLowerCase()),
    squares.indexOf(man) ^ mask,
    squares.indexOf(white ? "K" : "k") ^ mask,
    squares.indexOf(white ? "k" : "K") ^ mask,
    Number((turn === "w") !== white),
  );
  const d = build()[idx];
  return d === unknown ? null : { winner: white ? "w" : "b", plies: d };
}
if (typeof self !== "undefined" && typeof document === "undefined")
  self.onmessage = (e) => {
    const { fen, choices } = e.data;
    self.postMessage({
      fen,
      score: score(fen),
      choices: choices.map(([move, pos]) => [move, score(pos)]),
    });
  };
