import {Chess} from "./assets/chess.mjs";

export const ideas = [
  "Attack the king", "Protect my king", "Win material", "Save a piece",
  "Trade pieces", "Improve a piece", "Promote a pawn", "Play for a draw",
];
export const fears = [
  "Checkmate", "Losing material", "A counterattack", "A bad trade",
  "A passed pawn", "Running out of time", "No clear threat",
];
export const opposite = side => side === "w" ? "b" : "w";
export const color = side => side === "w" ? "White" : "Black";
const movePattern = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
function check(ok) {
  if (!ok) throw new Error("Invalid Second Chance challenge.");
}

// FEN, moves and IDs in links are untrusted. Only pass a canonical, playable
// position with consistent castling and en passant rights to the engine.
export function position(fen) {
  check(typeof fen === "string" && fen.length <= 105 &&
    /^[prnbqkPRNBQK1-8/]+ [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) \d{1,2} [1-9]\d{0,4}$/.test(fen));
  const g = new Chess(fen), turn = g.turn();
  const [, , castling, ep] = fen.split(" ");
  check(g.fen() === fen);
  for (const side of ["w","b"]) {
    const men = g.board().flat().filter(p => p?.color === side);
    const pawns = men.filter(p => p.type === "p").length;
    const king = men.find(p => p.type === "k");
    check(men.length <= 16 && pawns <= 8 && king && (side === turn || !g.isAttacked(king.square, turn)));
    const rank = side === "w" ? "1" : "8";
    for (const [file, right] of [["a","Q"],["h","K"]]) {
      if (castling.includes(side === "w" ? right : right.toLowerCase())) {
        const rook = g.get(file + rank);
        check(king.square === "e" + rank && rook?.type === "r" && rook.color === side);
      }
    }
  }
  if (ep !== "-") {
    const p = g.get(ep[0] + (turn === "w" ? "5" : "4"));
    check(!g.get(ep) && p?.type === "p" && p.color === opposite(turn) &&
      !g.get(ep[0] + (turn === "w" ? "7" : "2")));
  }
  check(!g.isGameOver());
  return g;
}

export function finishedGame(pgn, side) {
  check(["w","b"].includes(side) && typeof pgn === "string" && pgn.length <= 100000);
  const g = new Chess();
  g.loadPgn(pgn);
  check(["1-0","0-1","1/2-1/2"].includes(g.getHeaders().Result));
  const moves = g.history({verbose:true});
  check(moves.length > 0 && moves.length <= 600);
  return moves.map(m => ({fen:m.before, played:m.lan, san:m.san, side:m.color}));
}

export function pointOfInterest(rows, side) {
  const own = rows.filter(row => row.side === side);
  const options = own.length ? own : rows;
  return options.reduce((pick, row) =>
    (row.loss ?? 0) >= (pick.loss ?? 0) ? row : pick);
}

function answer(a, game) {
  check(Array.isArray(a) && a.length === 3);
  const [move, idea, fear] = a;
  check(typeof move === "string" && movePattern.test(move) &&
    Number.isInteger(idea) && idea >= 0 && idea < ideas.length &&
    Number.isInteger(fear) && fear >= 0 && fear < fears.length);
  if (game) check(game.moves({verbose:true}).some(m => m.lan === move));
  return [move,idea,fear];
}

// An invite contains the board and the played move but neither player's plan.
// Replies contain only an anonymous challenge ID and the respondent's plan.
// Both plans leave the host's browser together only via an explicit recap.
function message(input) {
  check(Array.isArray(input));
  const [kind, id, fen, side, played, a, b] = input;
  check(typeof id === "string" && /^[0-9a-f]{24}$/.test(id));
  if (kind === "reply") {
    check(input.length === 3);
    return [kind,id,answer(input[2])];
  }
  const lengths = {invite:5, saved:6, recap:7};
  check(typeof kind === "string" && input.length === lengths[kind] && ["w","b"].includes(side));
  const g = position(fen);
  check(typeof played === "string" && movePattern.test(played) &&
    g.moves({verbose:true}).some(m => m.lan === played));
  const result = [kind,id,fen,side,played];
  if (kind !== "invite") result.push(answer(a,g));
  if (kind === "recap") result.push(answer(b,g));
  return result;
}
export function linkFor(origin, input) {
  const data = message(input);
  check(data[0] !== "saved");
  const url = new URL(origin);
  url.search = "?go=second97";
  url.hash = "sc97=" + btoa(JSON.stringify(data)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/, "");
  return url.href;
}
export function readLink(text) {
  check(typeof text === "string" && text.length < 1024);
  const token = new URL(text).hash.match(/^#sc97=([\w-]{1,512})$/)?.[1];
  check(!!token);
  const data = message(JSON.parse(atob(token.replaceAll("-","+").replaceAll("_","/"))));
  check(data[0] !== "saved");
  return data;
}
export function combine(invite, plan) {
  check(invite[0] === "invite");
  return message(["saved", ...invite.slice(1), plan]);
}
export function reveal(saved, reply) {
  check(saved[0] === "saved" && reply[0] === "reply" && saved[1] === reply[1]);
  return message(["recap", ...saved.slice(1), reply[2]]);
}
export function pendingPlans(records, now = Date.now()) {
  if (!Array.isArray(records)) return [];
  return records.slice(0,24).filter(r => r?.data?.[0] === "saved" &&
    Number.isFinite(r.until) && r.until > now);
}
