import { parseGame } from './analysis.js';
import { shareButton } from './shareCards.js';

export function memberShare(pgn,rows,side,engine,commentary) {
  const game = parseGame(pgn);
  if (game.moves.length !== rows.length || rows.some((r,i)=>r.fen !== game.moves[i].before || r.played !== game.moves[i].lan)) throw Error('Review changed');
  const points = rows.map((r,ply)=>({r,ply})).filter(({r})=>r.side===side && r.bestU)
    .sort((a,b)=>b.r.loss-a.r.loss).slice(0,3)
    .map(({r,ply})=>({ply,best:r.bestU,note:commentary(r)}));
  const host = document.createElement('div');
  host.className = 'growth growth-share';
  if (points.length) shareButton(host,{pgn:game.pgn,engine_version:'Stockfish 19 '+engine,
    turning_point_fen:game.moves[points[0].ply].before,summary_json:{version:1,side,points,coach:'Academy Coach'}});
  return host;
}
