// The same command processor powers the public boards and the private
// postgame scanner. All scores are from the root player's perspective.
import { Chess } from '../../assets/chess.mjs';
import { bareKingMate } from './bareKing.js';
import { ranked_variations, play_position } from './wasm/gma_engine.js';

export function protocol(send) {
  let game = new Chess(), history = [], count = 1, skill = 20, last;
  const number = (line, name, defaultValue, max) => Math.min(max,
    Number(line.match(new RegExp('(?:^| )'+name+' (\\d+)'))?.[1] ?? defaultValue));
  return raw => {
    const line = raw.trim().replace(/\s+/g, ' ');
    if (line === 'uci') {
      count = 1;
      skill = 20;
      send('id name Crownforge WASM');
      send('id author GM Academy');
      send('option name MultiPV type spin default 1 min 1 max 256');
      send('option name Skill Level type spin default 20 min 0 max 20');
      send('uciok');
    } else if (line === 'isready') send('readyok');
    else if (line === 'ucinewgame') last = undefined;
    else if (line.startsWith('setoption name MultiPV ')) count = Math.max(1,number(line,'value',1,256));
    else if (line.startsWith('setoption name Skill Level ')) skill = number(line,'value',20,20);
    else if (line.startsWith('position ')) {
      const [root, moves=''] = line.slice(9).split(' moves ');
      if (root !== 'startpos' && !root.startsWith('fen ')) throw Error('Invalid position');
      game = root === 'startpos' ? new Chess() : new Chess(root.slice(4));
      history = [];
      if (moves) for (const move of moves.split(' ')) {
        history.push(game.fen());
        if (game.move(move).lan !== move) throw Error('Invalid history');
      }
    } else if (line.startsWith('go ')) {
      const fen = game.fen(), depth = number(line,'depth',32,64);
      const ms = number(line,'movetime',depth <= 5 ? 9000 : 650,10000);
      const limit = number(line,'nodes',8000000,8000000);
      const forced = line.split(' searchmoves ')[1]?.split(' ');
      if (!forced && count === 1 && line.includes('movetime') && !line.includes('nodes')) {
        // Board-only mate probe. Keep the proof and WASM fallback within
        // the same clock. Practice, full games and history searches are unchanged.
        let proof, remaining = ms;
        if (skill === 20 && !history.length && depth === 10 && line.endsWith(' mate 5')) {
          const started = performance.now();
          proof = bareKingMate(game, Math.min(900, ms / 2));
          remaining = Math.max(1, ms - Math.floor(performance.now() - started));
        }
        const r = proof ?? play_position(fen, history, depth, remaining, skill < 20 ? 800 + 100*skill : undefined, false,
          Math.floor(Math.random()*4294967296));
        if (r.bestMove) send('info depth '+r.depth+' multipv 1 score '+
          (r.mateIn == null ? 'cp '+r.scoreCp : 'mate '+r.mateIn)+' nodes '+r.nodes+' pv '+r.pv.join(' '));
        send('bestmove '+(r.bestMove || '(none)'));
        return;
      }
      const key = JSON.stringify([fen,history,depth,ms,limit]);
      if (last?.key !== key) {
        const [stats,...lines] = ranked_variations(fen,history,depth,ms,limit).split('\n');
        const [actual,nodes] = stats.split(' ').map(Number);
        last = {key,actual,nodes,lines:lines.map(s=>s.split(' '))};
      }
      const {actual,nodes,lines} = last;
      const rows = (forced ? lines.filter(row=>forced.includes(row[2])) : lines).slice(0,count);
      rows.forEach(([kind,value,...pv],i) => send('info depth '+actual+' multipv '+(i+1)+
        ' score '+kind+' '+value+' nodes '+nodes+' pv '+pv.join(' ')));
      send('bestmove '+(rows[0]?.[2] || '(none)'));
    }
  };
}
