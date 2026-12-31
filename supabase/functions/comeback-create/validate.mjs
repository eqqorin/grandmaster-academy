// Validate a single chess position and move, never a player's account or PGN.
export function position(Chess, { before, played, cp, odds, opening }) {
  if (
    typeof before !== "string" ||
    before.length > 105 ||
    !/^([prnbqkPRNBQK1-8]+\/){7}[prnbqkPRNBQK1-8]+ [wb] (-|K?Q?k?q?) (-|[a-h][36]) [0-9]{1,2} [1-9][0-9]{0,4}$/.test(
      before,
    ) ||
    typeof played !== "string" ||
    !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(played) ||
    !Number.isInteger(cp) ||
    cp >= 0 ||
    cp < -100000 ||
    !Number.isInteger(odds) ||
    odds < 0 ||
    odds > 100
  )
    throw Error();
  const b = new Chess(before);
  if (b.fen() !== before || b.isGameOver()) throw Error();
  const pieces = b.board().flat().filter(Boolean);
  for (const color of ["w", "b"]) {
    const army = pieces.filter((p) => p.color === color);
    const king = army.find((p) => p.type === "k");
    if (
      !king ||
      army.length > 16 ||
      army.filter((p) => p.type === "p").length > 8 ||
      (color !== b.turn() && b.isAttacked(king.square, b.turn()))
    )
      throw Error();
    for (const [flank, file] of [
      ["k", "h"],
      ["q", "a"],
    ]) {
      const rank = color === "w" ? "1" : "8",
        rook = b.get(file + rank);
      if (
        b.getCastlingRights(color)[flank] &&
        (king.square !== "e" + rank ||
          rook?.color !== color ||
          rook.type !== "r")
      )
        throw Error();
    }
  }
  if (b.move(played).lan !== played || b.isGameOver()) throw Error();
  const name =
    typeof opening === "string" && /^[\p{L} .’'–-]{1,70}$/u.test(opening)
      ? opening
      : "";
  return { p_fen: b.fen(), p_cp: cp, p_odds: odds, p_opening: name };
}
