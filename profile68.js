import { Chess, read, store, events } from "./ui68.js?v=122";
export const pieceNames = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
const mark = (fen) => fen.split(" ").slice(0, 4).join(" ");
export function validatePosition(fen) {
  if (
    typeof fen !== "string" ||
    fen.length > 102 ||
    fen.split(" ").length !== 6 ||
    !/^([prnbqkPRNBQK1-8]+\/){7}[prnbqkPRNBQK1-8]+ [wb] (-|K?Q?k?q?) (-|[a-h][36]) \d{1,3} [1-9]\d{0,4}$/.test(
      fen,
    )
  )
    throw Error("Invalid position");
  const g = new Chess(fen);
  for (const color of ["w", "b"]) {
    const men = g
      .board()
      .flat()
      .filter((p) => p?.color === color);
    if (
      men.length > 16 ||
      men.filter((p) => p.type === "p").length > 8 ||
      men.filter((p) => p.type === "k").length !== 1
    )
      throw Error("Invalid pieces");
    if (
      color !== g.turn() &&
      g.isAttacked(men.find((p) => p.type === "k").square, g.turn())
    )
      throw Error("Invalid position");
    const row = color === "w" ? 1 : 8;
    for (const [flag, file] of [
      ["k", "h"],
      ["q", "a"],
    ]) {
      if (
        !fen.split(" ")[2].includes(color === "w" ? flag.toUpperCase() : flag)
      )
        continue;
      if (
        g.get("e" + row)?.type !== "k" ||
        g.get("e" + row)?.color !== color ||
        g.get(file + row)?.type !== "r" ||
        g.get(file + row)?.color !== color
      )
        throw Error("Invalid castling");
    }
  }
  const ep = fen.split(" ")[3];
  if (ep !== "-") {
    const d = g.turn() === "w" ? -1 : 1,
      pawn = g.get(ep[0] + (+ep[1] + d));
    if (
      g.get(ep) ||
      pawn?.type !== "p" ||
      pawn.color === g.turn() ||
      g.get(ep[0] + (+ep[1] - d))
    )
      throw Error("Invalid position");
  }
  if (g.isGameOver()) throw Error("Choose a position before the game ended.");
  return g.fen();
}
export function rescueURL(fen) {
  const url = new URL("./", location.href);
  url.hash = "rescue=" + encodeURIComponent(validatePosition(fen));
  return url.href;
}
export function positions(game) {
  const b = new Chess(),
    side = game.white ? "w" : "b",
    rows = [];
  for (const [i, m] of game.moves.entries()) {
    if (b.turn() === side)
      rows.push({ fen: b.fen(), number: 1 + Math.floor(i / 2) });
    b.move(m);
  }
  return rows;
}
export function remember(fen, moves, side) {
  const existing = read("samples", []);
  const item = { fen, moves: moves.slice(0, 60), white: side === "w" };
  const list = [
    item,
    ...existing.filter(
      (g) =>
        String(g.moves) !== String(item.moves) ||
        g.fen !== item.fen ||
        g.white !== item.white,
    ),
  ];
  return store("samples", list.slice(0, 30));
}
export function profile(games) {
  let captures = 0,
    checks = 0,
    castled = 0,
    central = 0,
    developed = 0,
    count = 0,
    white = 0,
    black = 0;
  const book = new Map(),
    pieces = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    openings = new Map(),
    seen = new Set();
  for (const game of games) {
    const side = game.white ? "w" : "b",
      line = game.moves.slice(0, 60);
    const key = side + (game.fen || new Chess().fen()) + line.join(".");
    if (seen.has(key)) continue;
    let b;
    const sample = [];
    try {
      b = new Chess(game.fen);
      for (const uci of line) {
        const m = b.move(uci);
        if (m.color === side) sample.push(m);
      }
    } catch {
      continue;
    }
    if (!sample.length) continue;
    seen.add(key);
    if (game.white) white++;
    else black++;
    const first = side === "w" ? sample[0].san : "…" + sample[0].san;
    openings.set(first, (openings.get(first) || 0) + 1);
    for (const [i, m] of sample.entries()) {
      count++;
      pieces[m.piece]++;
      if (m.captured) captures++;
      if (/[+#]$/.test(m.san)) checks++;
      if (m.san.startsWith("O-O")) castled++;
      if (["e4", "e5", "d4", "d5"].includes(m.to)) central++;
      if (i < 6 && ["b", "n"].includes(m.piece)) developed++;
      const id = mark(m.before);
      if (!book.has(id)) book.set(id, new Map());
      const row = book.get(id);
      row.set(m.lan, (row.get(m.lan) || 0) + 1);
    }
  }
  const n = Math.max(1, count),
    rate = (x) => Math.round((x * 100) / n);
  const identity =
    count === 0
      ? "Awaiting games"
      : checks / n >= 0.12
        ? "King hunter"
        : captures / n >= 0.28
          ? "Material hunter"
          : central / n >= 0.2
            ? "Center player"
            : developed / seen.size >= 3
              ? "Rapid developer"
              : "All-rounder";
  return {
    identity,
    count,
    white,
    black,
    games: seen.size,
    book,
    pieces,
    captures: rate(captures),
    checks: rate(checks),
    center: rate(central),
    castled,
    opening: [...openings].sort((a, b) => b[1] - a[1])[0]?.[0],
  };
}
export function ghostMove(g, dna, random = Math.random) {
  const moves = g.moves({ verbose: true }),
    known = dna.book.get(mark(g.fen()));
  if (!moves.length || !dna.count) return null;
  const exact = moves.filter((m) => known?.has(m.lan));
  const candidates = exact.length ? exact : moves;
  const weights = candidates.map((m) => {
    if (exact.length) return known.get(m.lan);
    return (
      (1 + (dna.pieces[m.piece] * 8) / dna.count) *
      (m.captured ? 1 + dna.captures / 14 : 1) *
      (/[+#]$/.test(m.san) ? 1 + dna.checks / 5 : 1) *
      (["e4", "e5", "d4", "d5"].includes(m.to) ? 1 + dna.center / 7 : 1) *
      (m.san.startsWith("O-O")
        ? 1 + (dna.castled / Math.max(1, dna.games)) * 7
        : 1)
    );
  });
  let k = random() * weights.reduce((a, b) => a + b, 0);
  return {
    move: candidates.find((m, i) => (k -= weights[i]) < 0) || candidates.at(-1),
    exact: !!exact.length,
  };
}
export async function historyData() {
  let live;
  try {
    live = await events("road");
  } catch {}
  const sources = Array.isArray(live?.history) ? live.history : [];
  return {
    named: !!live?.named,
    rating: live?.rating,
    games: live?.games || 0,
    offline: !live || !Array.isArray(live.history),
    history: sources,
    dna: profile([...sources, ...read("samples", [])]),
  };
}
