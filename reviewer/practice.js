import { Chess } from "../assets/chess.mjs";

const names = {k:"king", q:"queen", r:"rook", b:"bishop", n:"knight", p:"pawn"};
const side = color => color === "w" ? "White" : "Black";
function node(tag, cls, text = "") {
  const item = document.createElement(tag);
  item.className = cls;
  item.textContent = text;
  return item;
}
function pieceArt(piece) {
  return window.academyPiece("kqrbnp".indexOf(piece.type) + (piece.color === "b" ? 6 : 0));
}
function squares(chess, interactive) {
  const grid = node("div", interactive ? "rd-board" : "rd-mini");
  const reverse = interactive && chess.turn() === "b";
  const cells = new Map();
  for (let i = 0; i < 64; ++i) {
    const index = reverse ? 63 - i : i;
    const file = "abcdefgh"[index % 8], rank = 8 - Math.floor(index / 8);
    const square = file + rank;
    const dark = (index % 8 + rank) % 2;
    const cell = node(interactive ? "button" : "div", dark ? "rd-cell rd-dark" : "rd-cell");
    if (interactive) {
      cell.type = "button";
      cell.dataset.square = square;
      cell.tabIndex = i ? -1 : 0;
      if (i % 8 === 0) cell.append(node("span", "rd-rank", rank));
      if (i >= 56) cell.append(node("span", "rd-file", file));
    }
    grid.append(cell);
    cells.set(square, cell);
  }
  function paint() {
    for (const [square, cell] of cells) {
      const piece = chess.get(square);
      cell.querySelector("svg")?.remove();
      if (piece) cell.append(pieceArt(piece));
      if (interactive) {
        const label = piece ? side(piece.color) + " " + names[piece.type] : "empty";
        cell.setAttribute("aria-label", square + ", " + label);
      }
    }
  }
  paint();
  return {grid, cells, paint};
}

export function miniBoard(chess) {
  const {grid} = squares(chess, false);
  grid.setAttribute("role", "img");
  grid.setAttribute("aria-label", "Before the last move. " + side(chess.turn()) + " to play.");
  return grid;
}

export function practice(host, pgn) {
  // Keep the entire move history so repetition is evaluated against earlier positions.
  const game = new Chess();
  game.loadPgn(pgn);
  const draw = game.isThreefoldRepetition();
  const explanation = game.getComment();
  const last = game.undo();
  const tip = game.getComment();
  const player = side(game.turn());
  const {grid, cells, paint} = squares(game, true);
  grid.setAttribute("role", "group");
  grid.setAttribute("aria-label", player + " to move. Use arrow keys to navigate and Enter to select.");
  const section = node("div", "rd-puzzle");
  const info = node("div", "rd-task");
  const status = node("p", "rd-status");
  status.setAttribute("role", "status");
  const hint = node("button", "rd-button rd-hint", "Show hint");
  const reset = node("button", "rd-button rd-reset", "Reset");
  hint.type = reset.type = "button";
  const clue = node("p", "rd-clue", tip + (draw ? " Look for the bishop that left b3 twice." : ""));
  const controls = node("div", "rd-controls");
  controls.append(hint, reset);
  info.append(node("p", "rd-label", player + " to move"),
    node("h3", "rd-goal", draw ? "Claim a draw by repetition" : "Find checkmate in one"),
    status, controls, clue);
  section.append(grid, info);
  host.replaceChildren(section);

  let selected = "", legal = [], solved = null;
  function report(state, message) {
    status.dataset.state = state;
    status.textContent = message;
    for (const [square, cell] of cells) {
      const option = legal.find(move => move.to === square);
      cell.setAttribute("aria-pressed", String(square === selected));
      cell.classList.toggle("rd-target", Boolean(option));
      cell.classList.toggle("rd-capture", Boolean(option?.captured));
      cell.classList.toggle("rd-played", solved?.from === square || solved?.to === square);
      cell.setAttribute("aria-disabled", String(Boolean(solved)));
    }
  }
  function showHint(open) {
    clue.hidden = !open;
    hint.textContent = open ? "Hide hint" : "Show hint";
    hint.setAttribute("aria-expanded", String(open));
  }
  function ready() {
    selected = "";
    legal = [];
    report("ready", draw ? "This position is one move away from appearing for a third time. Select a piece and its destination." :
      "Select a piece, then choose where it should move.");
  }
  hint.onclick = () => showHint(clue.hidden);
  reset.onclick = () => {
    if (solved) game.undo();
    solved = null;
    paint();
    hint.hidden = false;
    showHint(false);
    ready();
  };
  function play(square) {
    if (solved) return;
    if (square === selected) return ready();
    const piece = game.get(square);
    if (piece?.color === game.turn()) {
      selected = square;
      legal = game.moves({square, verbose:true});
      return report("selected", "The " + names[piece.type] + " on " + square +
        (legal.length ? " is selected. Choose a destination." : " has no legal moves. Try another piece."));
    }
    if (!selected) return report("retry", "Choose a " + player.toLowerCase() + " piece first.");
    if (!legal.some(move => move.to === square)) return report("retry", "That move is illegal. Choose a highlighted square.");
    const move = game.move({from:selected, to:square, promotion:"q"});
    selected = "";
    legal = [];
    if (draw ? game.isThreefoldRepetition() : game.isCheckmate()) {
      solved = move;
      paint();
      hint.hidden = clue.hidden = true;
      const lesson = move.san === last.san ? explanation :
        "The queen protects the bishop on f7. The king has no escape. The game ended with the other mate, " + last.san + ".";
      return report("solved", move.san + (draw ? " · Threefold repetition. " : " · Checkmate! ") + lesson);
    }
    game.undo();
    report("retry", move.san + (draw ? " doesn't repeat the position a third time. Try again." :
      " leaves " + (player === "White" ? "Black" : "White") + " a reply. Try again."));
  }
  for (const [square, cell] of cells) {
    cell.onfocus = () => {
      for (const other of cells.values()) other.tabIndex = other === cell ? 0 : -1;
    };
    cell.onclick = () => play(square);
    cell.onkeydown = event => {
      if (event.key === "Escape" && !solved) return ready();
      const offset = {ArrowUp:-8, ArrowDown:8, ArrowLeft:-1, ArrowRight:1}[event.key];
      if (!offset) return;
      event.preventDefault();
      const index = Array.prototype.indexOf.call(grid.children, cell);
      if ((offset === -1 && index % 8 === 0) || (offset === 1 && index % 8 === 7)) return;
      grid.children[index + offset]?.focus();
    };
  }
  showHint(false);
  ready();
}
