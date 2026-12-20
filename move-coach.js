// Short practice prompts. Each example comes from the legal moves of this
// position. These illustrate one idea, without claiming an engine evaluation.
const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export function ideaFor(game) {
  const legal = game.moves({ verbose: true });
  if (!legal.length) return null;
  const side = game.turn(), other = side === "w" ? "b" : "w";
  const rank = side === "w" ? "1" : "8";
  function idea(move, question, explanation) {
    return { move, question, answer: move.san + " · " + explanation };
  }
  const mate = legal.find(m => m.san.endsWith("#"));
  if (mate) return idea(mate, "Can you give checkmate in one move?",
    "The " + names[mate.piece] + " moves to " + mate.to + ". The king has no legal escape.");
  if (game.isCheck()) {
    const move = legal.find(m => m.captured) || legal.find(m => m.piece !== "k") || legal[0];
    return idea(move, "You’re in check. Can you capture, block or move your king?",
      move.piece === "k" ? "The king can safely move to " + move.to + " to escape check."
        : move.captured ? "Taking the " + names[move.captured] + " removes the check."
        : "The " + names[move.piece] + " blocks the line of check on " + move.to + ".");
  }
  const promote = legal.find(m => m.promotion === "q");
  if (promote) return idea(promote, "Which pawn can reach the last rank?",
    "On " + promote.to + " you can promote. Check for stalemate before choosing a queen.");
  const capture = legal.filter(m => m.captured && value[m.captured] > value[m.piece] && m.piece !== "k")
    .sort((a,b) => value[b.captured] - value[b.piece] - value[a.captured] + value[a.piece])[0];
  if (capture) return idea(capture, "Can you take a more valuable piece?",
    "Your " + names[capture.piece] + " can take the " + names[capture.captured] +
    " on " + capture.to + ". Check your opponent’s reply before committing.");
  const castle = legal.find(m => m.san.startsWith("O-O"));
  if (castle) return idea(castle, "How could you move the king away from the center?",
    "Castling brings the rook toward the center and moves the king to " + castle.to + ".");
  const center = legal.find(m => m.piece === "p" && ["e4","d4","e5","d5"].includes(m.to)
    && !m.captured && Math.abs(+m.to[1] - +m.from[1]) === 2 && !game.isAttacked(m.to, other));
  if (center) return idea(center, "Which pawn can claim space in the center?",
    "The pawn on " + center.to + " controls " + (center.to[0] === "e" ? "d" : "e") +
    (side === "w" ? "5" : "4") + ". See which lines have opened behind it.");
  const develop = legal.find(m => ["n","b"].includes(m.piece) && m.from[1] === rank &&
    "cdef".includes(m.to[0]) && m.to[1] !== rank && !game.isAttacked(m.to, other));
  if (develop) return idea(develop, "Which minor piece can you bring off the back rank?",
    "Develop the " + names[develop.piece] + " from " + develop.from + " toward the center.");
  const check = legal.find(m => m.san.endsWith("+"));
  if (check) return idea(check, "Can you find a check? What could they play in reply?",
    "This check forces a response. Make sure the " + names[check.piece] + " is safe afterward.");
  const take = legal.find(m => m.captured);
  if (take) return idea(take, "Which capture would you calculate first?",
    "Your " + names[take.piece] + " can take a " + names[take.captured] + ". Look for a recapture.");
  const move = legal.find(m => !game.isAttacked(m.to, other)) || legal[0];
  return idea(move, "Picture a move, then look for your opponent’s strongest reply.",
    "Try moving the " + names[move.piece] + " to " + move.to +
    ". What was it defending on " + move.from + "?");
}
