// Re-examine the two preceding studies. No chess engine or personal games.
import {Chess} from '../../../assets/chess.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {gameAudit, summarize} from '../threats/study.mjs';

const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const key = fen => fen.split(' ',4).join(' ');
const square = i => 'abcdefgh'[i&7] + (8-(i>>4));
const uci = m => square(m.from) + square(m.to) + (m.promotion || '');

function evaluate(game, source) {
  const moves = game.history({verbose:true});
  const start = moves.length-6;
  const position = moves[start].before;
  const b = new Chess(position);
  const past = new Map();
  for (const m of moves.slice(0,start+1)) {
    const k = key(m.before);
    past.set(k, (past.get(k) || 0)+1);
  }
  // After the defender's choice, a mate in three uses at most five plies.
  // One reply that survives suffices to reject a proposed attacking move.
  function forced(left) {
    if (left===0) return b.isCheckmate();
    const attacking = left%2===1;
    const legal = b._moves();
    if (!legal.length) return !attacking && b.isCheck();
    if (b.isDrawByFiftyMoves() || b.isInsufficientMaterial()) return false;
    const k = key(b.fen()), old = past.get(k) || 0;
    if (old>=2) return false;
    past.set(k,old+1);
    let result = !attacking;
    const next = moves[moves.length-left];
    // Prefer the game continuation to shorten the proof. Try other legal
    // moves whenever the logged choice does not resolve the node.
    if (left>=3 && next) {
      const i = legal.findIndex(m => uci(m)===next.lan);
      if (i>0) [legal[0],legal[i]]=[legal[i],legal[0]];
    }
    for (const move of legal) {
      b._makeMove(move);
      const value = forced(left-1);
      b._undoMove();
      if (value===attacking) {
        result = value;
        break;
      }
    }
    if (old) past.set(k,old); else past.delete(k);
    return result;
  }
  const escapes = [], losing = [];
  for (const m of b.moves({verbose:true})) {
    b.move(m.san);
    (forced(5) ? losing : escapes).push(m.san);
    b.undo();
  }
  assert.equal(b.fen(),position);
  assert(losing.includes(moves[start].san));
  return {source, round:+game.getHeaders().Round, ply:start+1, fen:position,
    played:moves[start].san, reply:moves[start+1].san, escapes, losing};
}

const previous = [], finalTurns = [], manifest = {};
for (const [directory,tag] of [['passers','passers-external'],['quiescence','horizon-external']]) {
  const file = read('../'+directory+'/'+tag+'.pgn');
  manifest[tag] = JSON.parse(read('../'+directory+'/matches.json'))[tag];
  assert.equal(createHash('sha256').update(file).digest('hex'),manifest[tag].pgn_sha256);
  for (const pgn of file.trim().split(/\n\s*\n(?=\[Event )/g)) {
    const game = new Chess();
    game.loadPgn(pgn);
    previous.push(gameAudit(Chess,pgn,tag,manifest));
    const row = evaluate(game,tag);
    finalTurns.push(row);
    console.error(tag, row.round, row.ply, row.escapes.length);
  }
}
const {report,critical} = summarize(previous,manifest,[],Object.keys(manifest));
assert.equal(report.turns,1485);
assert.equal(finalTurns.length,32);
console.log(JSON.stringify({report,critical,finalTurns},null,2));
