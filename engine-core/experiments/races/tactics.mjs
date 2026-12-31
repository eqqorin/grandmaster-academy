// Postgame, exact short mate review using only the paired offline logs.
// Entries are from the candidate's perspective. A longer survival need not save a game.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Chess} from '../../../assets/chess.mjs';

const scout = process.argv[2] === '--scouts';
assert(!process.argv[2] || scout);
const root = new URL(scout ? '../scouts/' : './',import.meta.url);
const tag = scout ? 'scout-external' : 'race-external';
const read = path => readFileSync(new URL(path,root),'utf8');
const digest = data => createHash('sha256').update(data).digest('hex');
const key = fen => fen.split(' ',4).join(' ');
const sq = n => 'abcdefgh'[n&7]+(8-(n>>4));
const uci = m => sq(m.from)+sq(m.to)+(m.promotion || '');

function checkGame(pgn, entry) {
  const g = new Chess();
  g.loadPgn(pgn);
  const h = g.getHeaders();
  const side = h.White.startsWith('gma-engine-') ? 'w' : 'b';
  assert.equal(h[side==='w'?'White':'Black'],entry.engines[0]+' ('+entry.hashes[0].slice(0,12)+')');
  assert.equal(h[side==='w'?'Black':'White'],entry.engines[1]+' ('+entry.hashes[1].slice(0,12)+')');
  const moves = g.history({verbose:true});
  const history = new Map();
  const turns = [];
  const escapes = [];
  let count = 0;
  for (let i=0; i<moves.length; i++) {
    const played = moves[i];
    const k = key(played.before);
    history.set(k,(history.get(k)||0)+1);
    if (i<16 || played.color!==side) continue;
    count++;
    const b = new Chess(played.before);
    function play(m,fn) {
      b._makeMove(m);
      try {
        if(b.isDrawByFiftyMoves() || b.isInsufficientMaterial()) return false;
        if(b._halfMoves<4) return fn();
        const k = key(b.fen()), old = history.get(k)||0;
        if(old>=2) return false;
        history.set(k,old+1);
        try {return fn();} finally {if(old)history.set(k,old);else history.delete(k);}
      } finally {b._undoMove();}
    }
    function mate(limit) {
      const legal=b._moves();
      for(const m of legal) {
        b._makeMove(m);
        const isMate=b.isCheckmate();
        b._undoMove();
        if(isMate) return {move:uci(m),distance:1};
      }
      if(limit<2) return false;
      if(limit===3) {
        const primary=moves[i+1]?.lan;
        legal.sort((a,b)=>Number(uci(b)===primary)-Number(uci(a)===primary));
      }
      for(const m of legal) {
        const ok=play(m,()=>{
          const replies=b._moves();
          return replies.length && replies.every(r=>play(r,()=>mate(limit-1)));
        });
        if(ok) return {move:uci(m),distance:limit};
      }
      return false;
    }
    const choices=b._moves();
    const actual=choices.find(m=>uci(m)===played.lan);
    assert(actual);
    const win=mate(2);
    const threat=play(actual,()=>mate(2));
    if(win || threat) {
      const safe=threat ? choices.filter(m=>!play(m,()=>mate(2))).map(uci) : [];
      turns.push({ply:i+1,played:played.lan,win,threat,safe});
    }
    if(g.isCheckmate() && g.turn()===side && i===moves.length-6) {
      const tracked=threat || play(actual,()=>mate(3));
      const alternative=choices.find(m=>m!==actual && !play(m,()=>mate(3)));
      if(alternative) {
        const byMove=b.moves({verbose:true}).map(m=>{
          const internal=choices.find(x=>uci(x)===m.lan);
          return [m.san,!!play(internal,()=>mate(3))];
        });
        escapes.push({ply:i+1,fen:played.before,actual:played.san,reply:moves[i+1].san,tracked,byMove});
      }
    }
    assert.equal(b.fen(),played.before);
  }
  return {round:Number(h.Round),side,count,turns,escapes};
}
const textPGN=read(tag+'.pgn');
const match=JSON.parse(read('matches.json'))[tag];
assert.equal(digest(textPGN),match.pgn_sha256);
const records=textPGN.trim().split(/\n\s*\n(?=\[Event )/g).map(p=>checkGame(p,match));
const turns=records.reduce((v,r)=>v+r.count,0);
assert.equal(turns,match.turns[0]);
assert.equal(records.length,16);
console.log(JSON.stringify({source:match.pgn_sha256,turns,records},null,2));
