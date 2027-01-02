// Rebuild the selected reply contexts from the archived openings and actual played moves.
// Record the piece/destination indices independently. The search never reads these data.
import {readFileSync} from 'node:fs';
import {Chess} from '../../../assets/chess.mjs';

function makeFixtures(Chess, load) {
  const index = m => {
    const sq = s => s.charCodeAt(0)-97 + 8*(Number(s[1])-1);
    const piece = 'pnbrqk'.indexOf(m.promotion || m.piece);
    if (piece < 0 || !/^[a-h][1-8]$/.test(m.to)) throw Error('Bad move');
    return 64*piece + sq(m.to);
  };
  const code = m => {
    if (m.promotion || m.captured) return null;
    return index(m);
  };
  const seen = new Set(), rows = [];
  for (const tag of ['passers','horizon']) {
    const review = JSON.parse(load(tag+'-review.json'));
    const pgn = load(review.match);
    const positions = new Map(review.cases.filter(r=>r.source.includes('early')).map(r=>[r.fen,r]));
    for(const raw of pgn.trim().split(/\n\s*\n(?=\[Event )/g)) {
      const board = new Chess();
      board.loadPgn(raw);
      const moves = board.history({verbose:true}), header = board.getHeaders();
      for(const [i,move] of moves.entries()) {
        const r=positions.get(move.before);
        if (!r || r.round!==header.Round || r.ply!==i+1) continue;
        const state = new Chess(move.before);
        if(i<16 || r.played!==move.san || seen.has(move.before)) throw Error('Wrong decision');
        const alt=state.move(r.suggested);
        if(alt.lan===move.lan || !alt.lan)throw Error('Missing distinct alternative');
        const prev=moves[i-1], side=move.color==='w'?0:1;
        if(prev.color===move.color || prev.after!==move.before) throw Error('Bad history');
        seen.add(move.before);positions.delete(move.before);
        rows.push({round:r.round,ply:r.ply,fen:move.before,side,prev:prev.lan,context:index(prev),
          played:move.lan,first:code(move),suggestion:alt.lan,second:code(alt)});
      }
    }
    if(positions.size)throw Error('Missing game');
  }
  if(rows.length!==15) throw Error('Expected exactly 15 early cases');
  return rows;
}
const read = file => readFileSync(new URL(
  '../'+(file==='passers-external.pgn'?'passers':'quiescence')+'/'+file,import.meta.url),'utf8');
console.log(JSON.stringify(makeFixtures(Chess, read),null,2));