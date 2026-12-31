import { Chess } from '../assets/chess.mjs';
import { init, terminate, analyzePosition, getMoveForRating, GMA } from '../src/engine/engineAdapter.js';

const field = id => document.getElementById('engine-' + id);
const board = field('board'), pick = field('pick'), side = field('side');
pick.querySelector('option[data-gma]').value = GMA;
const status = field('status'), stats = field('stats'), moves = field('moves');
const retry = field('retry'), back = field('back'), promotion = field('promotion');
const level = field('level');
const game = new Chess();
const history = [];
const pieces = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
let selected, last, promotionMove;
let revision = 0;
let ready = false;
let thinking = false;

function draw() {
  const locked = game.turn() !== side.value || game.isGameOver() || promotion.open;
  const targets = selected ? game.moves({ square: selected, verbose: true }).map(m => m.to) : [];
  const focus = board.contains(document.activeElement) && document.activeElement.dataset.square;
  const squares = document.createDocumentFragment();
  for (let index = 0; index < 64; index++) {
    const i = side.value === 'b' ? 63 - index : index;
    const square = 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));
    const button = document.createElement('button');
    const piece = game.get(square);
    const label = piece ? (piece.color === 'w' ? 'White ' : 'Black ') + pieces[piece.type] : 'empty';
    button.type = 'button';
    button.dataset.square = square;
    button.setAttribute('aria-label', square + ', ' + label);
    button.setAttribute('aria-pressed', String(selected === square));
    button.setAttribute('aria-disabled', String(locked));
    button.classList.toggle('dark', (i % 8 + Math.floor(i / 8)) % 2 === 1);
    button.classList.toggle('target', targets.includes(square));
    if (piece) button.append(window.academyPiece('kqrbnp'.indexOf(piece.type) + (piece.color === 'w' ? 0 : 6)));
    button.onclick = () => playSquare(square);
    squares.append(button);
  }
  board.replaceChildren(squares);
  if (focus) board.querySelector('[data-square="' + focus + '"]')?.focus({ preventScroll: true });
  window.ground233?.(board, game, side.value === 'b', last, { locked, selected });
  back.disabled = !history.some(m => m.color === side.value);
  moves.textContent = history.map((m, i) => (i % 2 ? '' : (i / 2 + 1) + '. ') + m.san).join(' ');
  moves.scrollTop = moves.scrollHeight;
}

function playSquare(square) {
  if (game.turn() !== side.value || game.isGameOver() || promotion.open) return;
  if (game.get(square)?.color === side.value) {
    selected = selected === square ? undefined : square;
    draw();
    return;
  }
  const move = selected && game.moves({ square: selected, verbose: true }).find(m => m.to === square);
  selected = undefined;
  if (!move) return draw();
  if (move.promotion) {
    promotionMove = { from: move.from, to: move.to };
    promotion.returnValue = '';
    promotion.showModal();
    return draw();
  }
  play(move);
}

promotion.onclose = () => {
  const move = promotionMove;
  promotionMove = undefined;
  if (move && promotion.returnValue) play({ ...move, promotion: promotion.returnValue });
  else draw();
};

function play(move) {
  last = game.move(move);
  history.push(last);
  refresh();
}

function cancel() {
  revision++;
  terminate();
  ready = thinking = false;
  selected = promotionMove = undefined;
  if (promotion.open) promotion.close();
  retry.hidden = true;
}

async function reply() {
  if (thinking || document.hidden) return;
  thinking = true;
  retry.hidden = true;
  const turn = ++revision;
  const name = pick.selectedOptions[0].textContent;
  status.textContent = name + ' is thinking…';
  try {
    if (!ready) {
      await init({ engineId: pick.value });
      if (turn !== revision) return;
      ready = true;
    }
    const options = { depth: 12, movetime: 650, historyFens: history.slice(-100).map(m => m.before) };
    const result = pick.value === GMA
      ? await getMoveForRating(game.fen(), level.value ? Number(level.value) : undefined, options)
      : await analyzePosition(game.fen(), options);
    if (turn !== revision) return;
    thinking = false;
    const uci = result.bestMove;
    if (!uci || !game.moves({ verbose: true }).some(m => m.lan === uci)) {
      throw new Error('No legal engine reply');
    }
    const mode = result.nnue === undefined ? '' : result.nnue ? ' · NNUE' : ' · Classical';
    stats.textContent = name + (result.tablebase ? ' · Syzygy · ' + result.category + ' · DTZ ' + result.dtz
      : result.book ? ' · Opening book'
      : mode + (result.threads ? ' · ' + result.threads + (result.threads === 1 ? ' thread' : ' threads') : '') + ' · Depth ' + result.depth + ' · ' + result.nodes.toLocaleString() + ' nodes');
    play({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch (error) {
    if (turn !== revision) return;
    cancel();
    status.textContent = name + ' could not move. Retry or switch engines.';
    retry.hidden = false;
    console.error(error);
  }
}

function refresh() {
  draw();
  const mine = game.turn() === side.value;
  if (game.isCheckmate()) status.textContent = mine ? 'Checkmate. The engine wins.' : 'Checkmate. You win!';
  else if (game.isStalemate()) status.textContent = 'Draw by stalemate.';
  else if (game.isThreefoldRepetition()) status.textContent = 'Draw by repetition.';
  else if (game.isInsufficientMaterial()) status.textContent = 'Draw by insufficient material.';
  else if (game.isDrawByFiftyMoves()) status.textContent = 'Draw by the fifty-move rule.';
  else if (mine) status.textContent = (last ? last.san + ' · ' : '') + (game.isCheck() ? 'Check! ' : '') + 'Your move.';
  else reply();
}

function reset() {
  cancel();
  game.reset();
  history.length = 0;
  last = undefined;
  stats.textContent = '';
  refresh();
}

back.onclick = () => {
  cancel();
  do {
    game.undo();
    history.pop();
  } while (history.length && game.turn() !== side.value);
  last = history.at(-1);
  stats.textContent = '';
  refresh();
};
pick.onchange = level.onchange = () => {
  cancel();
  field('level-label').hidden = pick.value !== GMA;
  stats.textContent = '';
  refresh();
};
field('level-label').hidden = pick.value !== GMA;
side.onchange = field('reset').onclick = reset;
retry.onclick = reply;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (thinking) cancel();
  } else refresh();
});
window.addEventListener('pagehide', cancel);
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
refresh();
