import { Chess } from "./assets/chess.mjs";
const square = (i) => "abcdefgh"[i % 8] + (8 - (i >> 3));
const expand = (fen) =>
  fen
    .split(" ")[0]
    .replaceAll("/", "")
    .replace(/[1-8]/g, (n) => ".".repeat(+n))
    .split("");
export function checked(fen) {
  const fields = fen.trim().split(/\s+/);
  if (
    fields.length !== 6 ||
    fields[0].split("/").length !== 8 ||
    !/^(-|K?Q?k?q?)$/.test(fields[2])
  )
    throw Error("Use a six-field FEN position.");
  const g = new Chess(fields.join(" ")),
    list = expand(fields[0]);
  for (const side of ["w", "b"]) {
    const kings = side === "w" ? "K" : "k",
      mine = list.filter(
        (m) => m !== "." && (m === m.toUpperCase()) === (side === "w"),
      );
    if (
      mine.length > 16 ||
      mine.filter((m) => m.toLowerCase() === "p").length > 8
    )
      throw Error("Too many pieces for one side.");
    if (
      side !== g.turn() &&
      g.isAttacked(square(list.indexOf(kings)), g.turn())
    )
      throw Error("The side that just moved cannot be in check.");
  }
  for (const [ch, a, b] of [
    ["K", 60, 63],
    ["Q", 60, 56],
    ["k", 4, 7],
    ["q", 4, 0],
  ])
    if (
      fields[2].includes(ch) &&
      (list[a] !== (a === 60 ? "K" : "k") || list[b] !== (a === 60 ? "R" : "r"))
    )
      throw Error("Remove castling rights for missing kings or rooks.");
  if (fields[3] !== "-") {
    const ep = fields[3],
      dir = g.turn() === "w" ? -1 : 1;
    if (
      g.get(ep) ||
      g.get(ep[0] + (+ep[1] + dir))?.type !== "p" ||
      g.get(ep[0] + (+ep[1] + dir)).color === g.turn() ||
      g.get(ep[0] + (+ep[1] - dir))
    )
      throw Error("Check the en passant square.");
  }
  return g.fen();
}
