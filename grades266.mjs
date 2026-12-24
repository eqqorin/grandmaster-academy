import { Chess } from "./assets/chess.mjs";

// Both scores come from searches of the SAME root, depth and side to move.
// A restricted search for the played move has the same sign as the full
// search, even for Black. Keep raw pawn loss untouched for the analysis board.
// These are teaching heuristics, not game probabilities or a rating estimate.
// The curve is nearly linear around equality and flattens in decided games.
// A mate occupies its endpoint. Different lengths of mate have the same value.
const value = ev => ev.mate ? 4 * Math.sign(ev.mate) : 4 * Math.tanh(ev.score / 4);
const impact = (best, actual) => Math.max(0, value(best) - value(actual));
const quality = loss => Math.round(100 * Math.exp(-loss / 3));
const material = { p:1, n:3, b:3, r:5, q:9 };
const names = { n:"knight", b:"bishop", r:"rook", q:"queen" };

// The collector supplies the verified rank-two score alongside the SAN lines.
// A large gap with no second winning line gets credit. SAN alone cannot show
// whether there was another good move. Avoid overclaiming at shallow depths.
function critical(best) {
  const alt = best.runner;
  return Number.isInteger(best.depth) && best.depth >= 8 &&
    Array.isArray(best.lines) && best.lines.length >= 2 &&
    alt?.depth === best.depth && !!alt.u && alt.u !== best.u &&
    Number.isFinite(alt.score) && !(alt.mate > 0) &&
    value(best) >= -0.35 && value(alt) <= 0.6 && impact(best,alt) >= 1.5;
}

// Verify a concrete offer in the engine line, never the highlight wording.
// The opponent must take the offered piece and the player must still have
// invested at least two pawns after their next turn. A routine exchange,
// promotion, immediate material recovery or a checking move alone won't do.
function sacrifice(best, played, move) {
  if (!move?.before || !names[move.piece] || move.promotion) return false;
  const line = best.pv?.trim().split(/\s+/);
  if (!line || line.length < 3 || line[0] !== played) return false;
  try {
    const board = new Chess(move.before);
    const offer = board.move(played), take = board.move(line[1]);
    if (offer.piece !== move.piece || offer.promotion || take.to !== offer.to ||
        take.captured !== offer.piece || take.promotion) return false;
    const follow = board.move(line[2]);
    const cost = material[offer.piece] - (material[offer.captured] || 0) -
      (material[follow.captured] || 0) - (follow.promotion ? material[follow.promotion] - 1 : 0);
    return cost >= 2;
  } catch { return false; }
}

export function grade266({prev, next, played, move, book, highlight, legalCount,
                          checkmate, stalemate, draw = false}) {
  if (!Number.isFinite(prev?.score) || !Number.isFinite(next?.score) ||
      (prev.depth != null && next.depth != null && prev.depth !== next.depth)) {
    throw new Error("Move grades require comparable scores at the same search depth.");
  }
  const tied = stalemate || draw;
  const terminal = stalemate ? "Stalemate." : draw ? "The game is drawn." : "";
  const grade = (label, reason = "", loss = 0) => ({label, reason, quality:quality(loss)});
  if (legalCount === 1) return {label:"Forced", quality:null,
    reason:(checkmate ? "Checkmate. " : terminal ? terminal + " " : "") +
      "This was your only legal move. It does not count toward accuracy."};
  if (checkmate) return grade("Best move");
  const top = !!played && played === prev.u;
  const actual = tied ? {score:0, mate:null} : next;
  const loss = impact(prev, actual);
  const best = prev.best || prev.u || "The engine move";
  const mate = prev.mate > 0;
  const prefix = terminal ? terminal + " " : "";

  // A finished draw overrides any non-zero search evaluation. A verified mating
  // alternative is equally decisive, even if it takes a few extra moves.
  if (tied && loss < 0.15) return grade(top ? "Best move" : "Excellent", terminal, loss);
  if (book && !tied && !prev.mate && !next.mate && loss < 0.55)
    return grade("Opening theory", "", loss);
  if (top && !tied) {
    const standout = critical(prev);
    const attack = mate && prev.mate >= 2 && prev.mate <= 5 && !(prev.runner?.mate > 0);
    if ((highlight || move?.san?.endsWith("+")) &&
        (attack || (standout && prev.score >= 1.5)) && sacrifice(prev, played, move)) {
      return grade("Brilliant", "You give up your " + names[move.piece] + " on " + move.to +
        ". Replay the capture to see how " + (mate ? "you force mate." : "you keep the advantage."));
    }
    if (attack) return grade("Great move", "You found a forced mate in " + prev.mate +
      ". Follow the line and check each defensive reply.");
    if (standout) return grade("Great move", "Compare the second engine line. " +
      (value(prev) >= 1 ? "Your move keeps a clear advantage." : "Your move avoids a serious disadvantage."));
    return grade("Best move");
  }
  if (actual.mate > 0) {
    const longer = mate && actual.mate > prev.mate;
    return grade(longer ? "Excellent" : "Best move",
      "Your move forces mate in " + actual.mate + "." +
      (longer ? " Compare " + best + " for a faster finish." : ""));
  }
  if (prev.mate < 0 && actual.mate < 0)
    return grade("Excellent", "The opponent already had a forced mate. Look earlier for a chance to defend.");
  if (actual.mate < 0) {
    const reason = "This allows mate in " + Math.abs(actual.mate) + ". Try " + best + " and check the opponent’s replies.";
    if (prev.score >= -2.5) return grade("Blunder", reason, Math.max(loss, 2.1));
    return grade(loss >= 1.15 ? "Mistake" : "Inaccuracy", reason, Math.max(loss, 0.55));
  }

  // Miss is reserved for a lost win or mating line with no clear disadvantage.
  // Throwing a won position into a losing one is instead a blunder.
  if (mate && actual.score >= 2.5) {
    return grade(loss < 0.15 ? "Excellent" : "Good",
      "You kept a winning advantage. " + best + " forced mate in " + prev.mate + ".", loss);
  }
  if ((mate || (prev.score >= 2.5 && actual.score <= 0.8)) && actual.score >= -0.35) {
    const reason = mate ? best + " forced mate in " + prev.mate + "." :
      best + " kept a winning advantage.";
    return grade("Miss", prefix + reason + " Replay the line to find the key move.", loss);
  }
  if (loss >= 2.1) return grade("Blunder", terminal, loss);
  if (loss >= 1.15) return grade("Mistake", terminal, loss);
  if (loss >= 0.55) return grade("Inaccuracy", terminal, loss);
  if (loss >= 0.15) return grade("Good", prefix + "A sound choice. Compare the line after " + best + ".", loss);
  return grade("Excellent", prefix + "Close to the engine’s first choice, " + best + ".", loss);
}
