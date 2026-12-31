import { Chess } from '../../assets/chess.mjs';
import { parseGame } from './analysis.js';
import { readReview } from './shareCards.js';
import { readyBoard } from './board.js';
import { showReview } from './review.js';

export function validateSnapshot(snapshot) {
  const {side,points,coach,version} = snapshot.summary_json;
  if (version !== 1 || !['w','b'].includes(side) || typeof coach !== 'string' || coach.length > 64 ||
      typeof snapshot.engine_version !== 'string' || snapshot.engine_version.length > 64 ||
      !Array.isArray(points) || !points.length || points.length > 3) throw Error('Invalid summary');
  const game = parseGame(snapshot.pgn);
  const seen = new Set();
  for (const {ply,best,note} of points) {
    const move = game.moves[ply];
    if (!Number.isInteger(ply) || seen.has(ply) || move?.color !== side || typeof note !== 'string' ||
        !note.trim() || note.length > 1200 || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(best) ||
        new Chess(move.before).move(best).lan !== best) throw Error('Invalid turning point');
    seen.add(ply);
  }
  if (game.moves[points[0].ply].before !== snapshot.turning_point_fen) throw Error('Position does not match game');
  return game.moves;
}
export async function loadReview(host,slug) {
  document.querySelector('.intro263 h1').textContent = 'Shared game review';
  host.innerHTML = '<p role="status">Opening review…</p>';
  try {
    const snapshot = await readReview(slug);
    const moves = validateSnapshot(snapshot);
    await readyBoard();
    showReview(host,snapshot,moves);
  } catch {
    host.textContent = 'This review could not be opened. Check the link or try again later.';
  }
  const link = document.createElement('a');
  link.textContent = 'Review your own game →'; link.href = '/game-review/';
  host.append(link);
}
