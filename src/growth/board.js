import { Chess } from '../../assets/chess.mjs';
import { init, analyzePosition, terminate } from '../engine/engineAdapter.js';

let assets;
export async function readyBoard() {
  if (!window.ground233) {
    assets ??= (async () => {
      const css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = '/assets/ground233.css?v=234';
      document.head.append(css);
      await import('../../board-colors.js?v=234');
      if (!window.academyPiece) await import('../../pieces.js?v=318');
      await import('../../assets/ground233.js?v=328');
    })();
    await assets;
  }
}

const names = {p:'pawn',n:'knight',b:'bishop',q:'queen',k:'king',r:'rook'};
let serial = 0;
export function board(container, side, play) {
  const root = document.createElement('div');
  root.id = 'growth-board-' + ++serial;
  root.className = 'growth-grid';
  root.setAttribute('role','group'); root.setAttribute('aria-label','Chessboard');
  container.replaceChildren(root);
  const black = side === 'b';
  let game, selected, last, locked;
  const squares = Array.from({length:64}, (_,i) => {
    const j = black ? 63-i : i;
    const square = 'abcdefgh'[j%8] + (8 - Math.floor(j/8));
    const cell = document.createElement('button');
    cell.type = 'button'; cell.dataset.square = square;
    cell.onclick = () => {
      if (locked) return;
      if (selected && game.moves({verbose:true,square:selected}).some(m => m.to === square)) {
        const from = selected;
        selected = null;
        play(from,square);
      } else {
        selected = game.get(square)?.color === side && selected !== square ? square : null;
        draw();
      }
    };
    root.append(cell);
    return cell;
  });
  function draw() {
    root.dataset.fen = game.fen();
    for (const cell of squares) {
      const sq = cell.dataset.square, piece = game.get(sq);
      cell.disabled = locked;
      cell.setAttribute('aria-pressed', String(sq === selected));
      cell.setAttribute('aria-label', sq + (piece ? ' ' + (piece.color === 'w' ? 'White ' : 'Black ') + names[piece.type] : ''));
      if (cell.dataset.token !== (piece ? piece.color + piece.type : '-')) {
        cell.dataset.token = piece ? piece.color + piece.type : '-';
        cell.replaceChildren();
        if (piece) cell.append(window.academyPiece('kqrbnp'.indexOf(piece.type) + (piece.color === 'w' ? 0 : 6)));
      }
    }
    window.ground233(root,game,black,last,{selected,locked});
  }
  return {
    show(position,move,disabled=true) { game = position; last = move; selected = null; locked = disabled; draw(); },
    destroy() { window.ground233(root,null); root.remove(); }
  };
}

// Chess.js adjudicates every move. A reset invalidates even a late worker reply.
export function practice(host, fen, {bot='Academy Guide', onSave, goal='', firstMove} = {}) {
  host.innerHTML = `<div class="growth-frame"></div>
    <div class="growth-controls"><label>Promote to <select aria-label="Promote to">
      <option value="q">Queen</option><option value="r">Rook</option><option value="n">Knight</option><option value="b">Bishop</option>
    </select></label><button type="button">Restart</button></div>
    <p role="status"></p><div class="growth-line"></div>`;
  let game = new Chess(fen), epoch = 0, last;
  const side = game.turn(), status = host.querySelector('p'), moves = host.querySelector('.growth-line');
  const surface = board(host.firstElementChild,side,move);
  function render() {
    const over = game.isGameOver();
    surface.show(game,last,over || game.turn() !== side);
    moves.textContent = game.history().join('  ');
    if (over) {
      terminate();
      const saved = game.isDraw() || game.turn() !== side;
      status.textContent = game.isDraw() ? 'Draw.' : saved ? 'Checkmate. You won!' : 'Checkmate. Try a different line.';
      if (saved) onSave?.();
      return true;
    }
    status.textContent = game.turn() === side ? (game.isCheck() ? 'Check. ' : '') + (last ? 'Your move.' : goal || 'Your move.') : bot + ' is thinking…';
    return false;
  }
  async function move(from,to) {
    if (game.turn() !== side || game.isGameOver()) return;
    const turn = ++epoch;
    last = game.move({from,to,promotion:host.querySelector('select').value});
    if (render()) return;
    const hint = firstMove && game.history().length === 1 && last.lan === firstMove;
    try {
      await init({engineId:'gma-engine'});
      if (turn !== epoch) return;
      const historyFens = game.history({verbose:true}).map(m => m.before);
      const result = await analyzePosition(game.fen(),{depth:7,movetime:450,historyFens});
      if (turn !== epoch) return;
      last = game.move(result.bestMove);
      if (!render() && hint) status.textContent = 'You found the idea. ' + status.textContent;
    } catch {
      if (turn === epoch) {
        game.undo(); last = game.history({verbose:true}).at(-1); render();
        status.textContent = 'Could not load the engine. Your move was undone. Try again.';
      }
    }
  }
  host.querySelector('.growth-controls button').onclick = () => {
    epoch++; terminate(); game = new Chess(fen); last = null; render();
  };
  render();
  return () => { epoch++; terminate(); surface.destroy(); };
}
