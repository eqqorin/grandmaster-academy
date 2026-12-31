import '../crownforge.js';
import '../board-motion.js';
import { Chess } from "../assets/chess.mjs";
import "../pieces.js?v=93";

// Fixed teaching lines. No account or game API required.
const games = [
  {
    title: "The attack on f7", key: 6,
    line: "e4 c5 Bc4 Nc6 Qh5 Nf6 Qxf7#",
    notes: [
      "Follow White’s bishop and queen. They can both reach the same vulnerable pawn.",
      "Moving the e-pawn opens a path for the bishop on f1 and the queen on d1.",
      "Black chooses the Sicilian Defense. The pawn on c5 controls d4.",
      "From c4 the bishop looks straight at f7. Only the king guards that pawn.",
      "The knight supports a future advance in the center. Watch the diagonal from c4 to f7.",
      "White attacks f7 twice. Black could block the queen’s path with 3…g6.",
      "Black attacks the queen. Two white pieces can take on f7. Can you find both mates?",
      "The bishop on c4 protects the queen on f7. The king has no escape. White could also have played Bxf7#, with the queen protecting the bishop."
    ]
  },
  {
    title: "A smothered king", key: 13,
    line: "Nf3 Nc6 e4 e5 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#",
    notes: [
      "Watch how White’s own pieces end up blocking every escape square for the king.",
      "The knight on f3 controls e5 and d4. It also clears one square for castling.",
      "Black develops a knight, ready to defend a pawn on e5.",
      "This pawn controls d5 and makes room for the bishop on f1.",
      "The two central pawns now face each other. White’s knight attacks e5, and Black’s knight defends it.",
      "White aims the bishop at f7, a pawn protected only by the king.",
      "Black offers the e5 pawn. The knight on d4 also eyes c2, where a check could fork the king and rook.",
      "White grabs the pawn. From f3 the knight guarded g5. Which black piece can use that square now?",
      "A double attack. Black threatens both the knight on e5 and the pawn on g2.",
      "White forks the queen and rook. Before counting the material, look for Black’s threats against the king.",
      "The queen escapes the fork with a capture and now attacks the rook on h1.",
      "White saves the rook on f1. That square is no longer available to the white king.",
      "The queen checks down the open e-file. The knight on d4 is close enough to join the attack.",
      "White blocks the check, but the bishop is pinned to the king. Which knight move would give check on a square the bishop guards?",
      "The e2 bishop cannot take the knight without exposing its king to the queen. White’s own pieces occupy every escape square."
    ]
  },
  {
    title: "The returning bishop", key: 17,
    line: "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O d3 d6 c3 Na5 Bc2 Nc6 Bb3 Na5 Bc2 Nc6 Bb3",
    notes: [
      "This game ends without a capture. Track the black knight and the light-squared bishop once both kings have castled.",
      "White claims central space and clears a diagonal for the bishop.",
      "Black replies symmetrically and controls d4.",
      "The knight attacks the pawn on e5.",
      "Black develops a knight to defend e5.",
      "This is the Ruy Lopez. The bishop puts pressure on the knight defending e5.",
      "The pawn attacks the bishop. White can exchange it for the knight or retreat.",
      "Retreating to a4 keeps the pressure on c6.",
      "Black develops the other knight with an attack on e4.",
      "White castles. The king moves to g1 and the rook comes to f1.",
      "The bishop steps off f8 so Black can castle too.",
      "The rook guards the e4 pawn along the e-file.",
      "Black gains space on the queenside and attacks the bishop again.",
      "From b3 the bishop points toward f7.",
      "Both kings have castled. Neither side can castle again.",
      "The d-pawn supports e4 and opens a diagonal for the bishop on c1.",
      "Black adds another defender to e5.",
      "First appearance. The c-pawn vacates c2 for the bishop. Remember this position with Black to move.",
      "Black’s knight chases the bishop on b3.",
      "The bishop finds shelter on c2, where it protects the pawn on d3.",
      "The knight returns to c6. Which white move would restore the position after 9.c3?",
      "Second appearance. The same pieces occupy the same squares, with Black to move and the same legal options.",
      "Black chases the bishop again. The first position is one more cycle away.",
      "Again the bishop retreats to c2. White could have chosen a different retreat to break the cycle.",
      "The knight returns to c6. Look at the position after 9.c3 and compare it with the next move.",
      "Draw claimed. The same position occurred after 9.c3, 11.Bb3 and 13.Bb3. Black had the move and the same legal options each time."
    ]
  }
];

const byId = id => document.getElementById(id);
const picker = byId("game");
const list = byId("moves");
const pieceNames = { p: "pawn", r: "rook", b: "bishop", n: "knight", q: "queen", k: "king" };
const side = color => color === "w" ? "White" : "Black";
const label = (move, ply) => Math.ceil(ply / 2) + (ply % 2 ? ". " : "… ") + move.san;
let positions, buttons, ply, game, result, flipped = false;

const analyze = byId("analyze");
const depthPicker = byId("depth");
const modePicker = byId("engineMode");
const evaluation = byId("evaluation");
const hint = byId("engineHint");
let engine, timeout;
let full = false;

function stopAnalysis(message = "") {
  clearTimeout(timeout);
  engine?.terminate();
  engine = null;
  evaluation.textContent = message;
  analyze.textContent = "Analyze position";
}

function chooseEngine(useFull) {
  stopAnalysis();
  full = useFull;
  modePicker.value = full ? "full" : "lite";
  hint.textContent = "Crownforge runs on this device when you analyze.";
}

// Accept exact scores at the requested depth. A verified mate in one
// can finish earlier and must report its actual search depth.
// Replay the sample history so the engine can account for repeated positions.
analyze.onclick = () => {
  if (engine) return stopAnalysis("Analysis stopped.");
  const requested = Number(depthPicker.value);
  if (ply === positions.length - 1 || ![3,4,5,6].includes(requested)) return;
  const depth = gmCrownforge.depth(requested);
  // A browser restoring a previous selection must never trigger a large download.
  if (modePicker.value !== (full ? "full" : "lite")) return chooseEngine(false);
  const version = "Crownforge";
  const expected = "id name Crownforge WASM";
  // loadGame already validated every move. Preserve full history for the
  // engine and use the selected snapshot for the single returned move.
  const snapshot = positions[ply];
  const moves = positions.slice(1, ply + 1).map(p => p.move.lan);
  const unavailable = () => stopAnalysis(version + " unavailable. You can still replay the game.");
  try {
    // Each upstream single-thread worker loads its matching .wasm file beside it.
    engine = gmCrownforge.open("/src/engine/uciWorker.js");
    const worker = engine;
    let score, identified = false, configured = false, searching = false;
    analyze.textContent = "Stop analysis";
    evaluation.textContent = "Loading " + version + "…";
    timeout = setTimeout(() => stopAnalysis(version + " timed out while loading."), full ? 180000 : 60000);
    worker.onerror = worker.onmessageerror = () => { if (worker === engine) unavailable(); };
    worker.onmessage = ({data}) => {
      if (worker !== engine) return;
      const line = String(data).trim();
      if (line.startsWith("id name ")) {
        if (line !== expected) return unavailable();
        identified = true;
      } else if (line === "uciok") {
        if (!identified || configured) return unavailable();
        configured = true;
        worker.postMessage("setoption name Skill Level value 20");
        worker.postMessage("setoption name MultiPV value 1");
        worker.postMessage("isready");
      } else if (line === "readyok") {
        if (!configured || searching) return unavailable();
        searching = true;
        clearTimeout(timeout);
        timeout = setTimeout(() => stopAnalysis("Analysis timed out. Try a lower depth or retry."), 60000);
        evaluation.textContent = "Analyzing with " + version + " at depth " + depth + "…";
        worker.postMessage("ucinewgame");
        worker.postMessage("position startpos" + (moves.length ? " moves " + moves.join(" ") : ""));
        worker.postMessage("go depth " + depth);
      } else if (searching && line.startsWith("info ")) {
        const actual = Number(line.match(/\bdepth (\d+)/)?.[1]);
        const value = line.match(/\bscore (cp|mate) (-?\d+)\b/);
        if (value && !/\b(upperbound|lowerbound)\b/.test(line)) {
          if (actual !== depth && !(actual > 0 && actual < depth && value[1] === 'mate' && value[2] === '1')) return;
          score = { depth: actual, kind: value[1], value: Number(value[2]), move: line.match(/\bpv (\S+)/)?.[1] };
        }
      } else if (searching && line.startsWith("bestmove ")) {
        const lan = line.split(/\s+/)[1];
        let move;
        if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(lan)) {
          try {
            move = new Chess(snapshot.fen).move({from:lan.slice(0,2),to:lan.slice(2,4),promotion:lan[4]});
          } catch { /* Reject illegal engine output below. */ }
        }
        if (!move || move.lan !== lan || !score || score.move !== lan ||
            (score.depth !== depth && !move.san.endsWith('#'))) return stopAnalysis("No reliable score at this depth.");
        const white = snapshot.turn === "w" ? score.value : -score.value;
        const leader = white > 0 ? "White" : "Black";
        const estimate = score.kind === "mate" ? leader + " mates in " + Math.abs(white)
          : white === 0 ? "Even" : leader + " +" + (Math.abs(white) / 100).toFixed(2) + " pawns";
        stopAnalysis(label(move, ply + 1) + " · " + estimate + " · " + version + " · Depth " + score.depth);
      }
    };
    worker.postMessage("uci");
  } catch { unavailable(); }
};
chooseEngine(false);
modePicker.addEventListener("change", () => chooseEngine(modePicker.value === "full"));
depthPicker.addEventListener("change", () => stopAnalysis());
window.addEventListener("pagehide", () => chooseEngine(false));
window.addEventListener("pageshow", event => { if (event.persisted) chooseEngine(false); });

function frame(chess, move) {
  return { fen: chess.fen(), squares: chess.board().flat(), turn: chess.turn(), check: chess.isCheck(), move };
}

function drawBoard(position) {
  const occupied = [];
  const board = byId("board");
  const rebuild = board.children.length !== 64 || board.firstElementChild.dataset.square !== (flipped ? "h1" : "a8");
  const cells = rebuild ? document.createDocumentFragment() : null;
  for (let i = 0; i < 64; i++) {
    const index = flipped ? 63 - i : i;
    const file = "abcdefgh"[index % 8];
    const rank = 8 - Math.floor(index / 8);
    const cell = rebuild ? document.createElement("span") : board.children[i];
    if (rebuild) {
      cell.className = "square";
      cell.dataset.square=file+rank;
      if ((i % 8 + Math.floor(i / 8)) % 2) cell.classList.add("dark");
      if (i % 8 === 0) cell.dataset.rank = rank;
      if (i >= 56) cell.dataset.file = file;
      cells.append(cell);
    }
    cell.classList.toggle("recent", [position.move?.from, position.move?.to].includes(file + rank));
    cell.classList.toggle("check", !!position.check && position.squares[index]?.type === "k" && position.squares[index].color === position.turn);
    const piece = position.squares[index];
    if (piece) {
      const id = "kqrbnp".indexOf(piece.type) + (piece.color === "b" ? 6 : 0);
      if (cell.firstElementChild?.dataset.slot !== String(id)) cell.replaceChildren(window.academyPiece(id));
      occupied.push(side(piece.color) + " " + pieceNames[piece.type] + " on " + file + rank);
    } else if (cell.firstElementChild) cell.replaceChildren();
  }
  if (rebuild) board.replaceChildren(cells);
  board.setAttribute("aria-label", (flipped ? "Black" : "White") + " at bottom. " + occupied.join(", ") + ".");
}

function show(target) {
  const end = positions.length - 1;
  ply = Math.max(0, Math.min(end, target));
  analyze.disabled = depthPicker.disabled = modePicker.disabled = ply === end;
  stopAnalysis(ply === end ? "Game over. Step back to analyze a position." : "");
  const position = positions[ply];
  drawBoard(position);
  if (ply === end) window.inviteGuest230?.(byId("last").parentElement);
  byId("turn").textContent = ply === end ? result : side(position.turn) + " to move" + (position.check ? " · Check" : "");
  byId("move").textContent = ply ? label(position.move, ply) : "Starting position";
  byId("note").textContent = game.notes[ply];
  byId("progress").textContent = ply + " / " + end;
  for (const id of ["first", "back"]) byId(id).setAttribute("aria-disabled", String(ply === 0));
  for (const id of ["next", "last"]) byId(id).setAttribute("aria-disabled", String(ply === end));
  for (const button of buttons) button.removeAttribute("aria-current");
  if (!ply) {
    list.scrollTop = 0;
    return;
  }
  const selected = buttons[ply - 1];
  selected.setAttribute("aria-current", "step");
  // Scroll only the notation panel. On a phone the board should stay in view.
  const row = selected.getBoundingClientRect();
  const box = list.getBoundingClientRect();
  if (row.top < box.top + 4) list.scrollTop += row.top - box.top - 4;
  else if (row.bottom > box.bottom - 4) list.scrollTop += row.bottom - box.bottom + 4;
}

function loadGame(index) {
  game = games[index];
  const chess = new Chess();
  positions = [frame(chess, null)];
  buttons = [];
  list.replaceChildren();
  for (const san of game.line.split(" ")) {
    const move = chess.move(san, { strict: true });
    const step = positions.length;
    positions.push(frame(chess, move));
    if (step % 2) {
      const number = document.createElement("span");
      number.textContent = Math.ceil(step / 2) + ".";
      number.setAttribute("aria-hidden", "true");
      list.append(number);
    }
    const button = document.createElement("button");
    button.textContent = move.san;
    button.setAttribute("aria-label", "Move " + Math.ceil(step / 2) + ", " + side(move.color) + " " + move.san);
    button.addEventListener("click", () => show(step));
    buttons.push(button);
    list.append(button);
  }
  if (chess.isCheckmate()) result = side(positions.at(-1).move.color) + " wins by checkmate";
  else if (chess.isThreefoldRepetition()) result = "Draw by repetition";
  else throw new Error("Unfinished sample game");
  byId("result").textContent = result;
  show(game.key);
}

games.forEach((entry, i) => picker.add(new Option((i + 1) + ". " + entry.title, String(i))));
picker.addEventListener("change", () => loadGame(picker.selectedIndex));
byId("first").onclick = () => show(0);
byId("back").onclick = () => show(ply - 1);
byId("next").onclick = () => show(ply + 1);
byId("last").onclick = () => show(positions.length - 1);
byId("key").onclick = () => show(game.key);
byId("flip").onclick = () => {
  flipped = !flipped;
  byId("flip").setAttribute("aria-pressed", String(flipped));
  drawBoard(positions[ply]);
};
document.addEventListener("keydown", event => {
  if (event.target === picker || event.target === depthPicker || event.target === modePicker ||
      event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const moveFocused = list.contains(document.activeElement);
  show(ply + (event.key === "ArrowRight" ? 1 : -1));
  if (moveFocused) (ply ? buttons[ply - 1] : byId("first")).focus({ preventScroll: true });
});
byId("loading").hidden = true;
byId("viewer").hidden = false;
loadGame(0);
