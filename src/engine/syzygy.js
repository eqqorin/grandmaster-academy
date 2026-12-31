import { Chess } from '../../assets/chess.mjs';
import { project } from '../../config.js';

const endpoint = new URL('/functions/v1/syzygy-probe', project);
const wdl = new Map();
const pieces = fen => fen.split(/\s/, 1)[0].replace(/[1-8/]/g, '').length;
const key = fen => fen.split(' ').slice(0, 4).join(' ');
const canonical = game => game.fen().replace(/ \d+$/, ' 1');
const result = new Map([['win', 1], ['loss', -1], ['draw', 0], ['cursed-win', 0], ['blessed-loss', 0]]);

function remember(fen, category) {
  if (!result.has(category) || pieces(fen) > 5) return;
  wdl.delete(fen);
  wdl.set(fen, result.get(category));
  if (wdl.size > 128) wdl.delete(wdl.keys().next().value);
}

export function cachedOutcomes() {
  return Array.from(wdl, ([fen, sign]) => sign + ' ' + fen).join('\n');
}

export function eligible(fen) {
  const fields = fen.trim().split(/\s+/);
  return (fields.length === 4 || fields.length === 6) && fields[2] === '-' &&
    pieces(fields[0]) <= 6 && Number(fields[4] ?? 0) < 100;
}

// The upstream ranks moves for the parent, but each move's category is
// from the child's side to move. DTZ is neither a centipawn nor a mate score.
export async function probe(fen, history, signal) {
  const game = new Chess(fen);
  const other = game.turn() === 'w' ? 'b' : 'w';
  if (game.isGameOver() || game.isAttacked(game.findPiece({ type: 'k', color: other })[0], game.turn())) return;
  const root = canonical(game);
  const path = history.map(f => key(new Chess(f).fen()));
  if (path.at(-1) === key(root)) path.pop();
  if (path.includes(key(root))) return;
  const url = new URL(endpoint);
  url.searchParams.set('fen', root);
  const response = await fetch(url, { signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
  if (!response.ok) { await response.body?.cancel(); return; }
  const data = await response.json();
  const best = data?.moves?.[0];
  const sign = result.get(data?.category);
  if (data?.fen !== root || !Number.isSafeInteger(data.dtz) || !Array.isArray(data.moves) ||
      sign === undefined || result.get(best?.category) !== -sign ||
      (sign && Math.sign(data.dtz) !== sign) || (data.category === 'draw' && data.dtz !== 0)) return;
  const legal = new Map(game.moves({ verbose: true }).map(m => [m.lan, m.after]));
  if (!legal.has(best.uci) || path.includes(key(legal.get(best.uci)))) return;
  remember(root, data.category);
  for (const m of data.moves) {
    const child = legal.get(m.uci);
    if (child) remember(child.replace(/ \d+$/, ' 1'), m.category);
  }
  return { bestMove: best.uci, pv: [best.uci], scoreCp: sign === 0 ? 0 : null, mateIn: null,
    depth: 0, nodes: 0, nps: 0, book: false, tablebase: 'syzygy', wdl: sign,
    dtz: data.dtz, category: data.category };
}
