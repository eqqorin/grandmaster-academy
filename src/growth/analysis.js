import { Chess } from '../../assets/chess.mjs';
import { legalPosition } from '../../engine140.js';
import { GMA, init, analyzePosition, terminate } from '../engine/engineAdapter.js';

export function parseGame(pgn) {
  if (typeof pgn !== 'string' || !pgn.trim() || pgn.length > 65536) throw Error('Paste one game up to 64 KB.');
  const game = new Chess();
  try { game.loadPgn(pgn.trim()); } catch { throw Error('Could not read that PGN. Check the moves and try again.'); }
  const moves = game.history({verbose:true});
  if (!moves.length || moves.length > 600) throw Error('Choose a game with 1 to 600 half-moves.');
  legalPosition(moves[0].before);
  // Rebuild from the legal main line only. Strip names, dates, links, comments and clocks.
  const clean = new Chess(moves[0].before);
  for (const move of moves) clean.move(move.lan);
  const result = game.getHeaders().Result;
  if (['1-0','0-1','1/2-1/2'].includes(result)) clean.setHeader('Result',result);
  return {pgn:clean.pgn(),moves,result};
}
const score = r => r.scoreCp ?? (r.mateIn > 0 ? 1 : -1) * (100000 - Math.abs(r.mateIn));
function coach(move, best, reply) {
  const comparison = move.lan === best.lan ? move.san + ' matches the engine’s first choice.' :
    'You played ' + move.san + '. Compare it with ' + best.san + '.';
  const idea = best.san.endsWith('#') ? 'It is checkmate.' : best.san.endsWith('+') ? 'Check limits the replies.'
    : best.captured ? 'Count the possible recaptures on ' + best.to + '.' : 'What changes around ' + best.to + '?';
  return [comparison,idea,reply ? 'After ' + move.san + ', calculate ' + reply.san + ' first.' : ''].filter(Boolean).join(' ');
}
export async function analyze(game, side, progress, signal) {
  const {moves,pgn} = game, historyFens = [], rows = [];
  const search = fen => analyzePosition(fen,{depth:5,movetime:65,historyFens});
  try {
    signal.throwIfAborted();
    await init({engineId:'gma-engine'});
    let before = await search(moves[0].before);
    for (const [ply,move] of moves.entries()) {
      signal.throwIfAborted();
      progress(ply+1,moves.length);
      historyFens.push(move.before);
      const after = await search(move.after);
      if (move.color === side && before.bestMove) {
        const best = new Chess(move.before).move(before.bestMove);
        const reply = after.bestMove ? new Chess(move.after).move(after.bestMove) : null;
        const loss = best.lan === move.lan ? 0 : Math.max(0,score(before)+score(after));
        rows.push({ply,loss,best:best.lan,note:coach(move,best,reply)});
      }
      before = after;
    }
  } finally { if (!signal.aborted) terminate(); }
  signal.throwIfAborted();
  if (!rows.length) throw Error('No moves to review for this side.');
  const points = rows.sort((a,b) => b.loss-a.loss || b.ply-a.ply).slice(0,3).map(({ply,best,note})=>({ply,best,note}));
  return {pgn,engine_version:GMA,turning_point_fen:moves[points[0].ply].before,
    summary_json:{version:1,side,points,coach:'Academy Coach'}};
}
