// Player-free study. Use the pinned project copy of chess.js for consistent move generation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Chess} from '../../../assets/chess.mjs';

const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const digest = data => createHash('sha256').update(data).digest('hex');
assert.equal(digest(read('../../../assets/chess.mjs')),'76c7c34f0e2e9ab076521a5d6fe786a9cce537bb1b6f29d32a9c9970b5b232d2');

// Replay previous research matches without engine calls. Board indices are 0x88.
const file = s => s & 7;
const homeRank = (s, c) => c === 'w' ? 7-(s>>4) : s>>4;
const square = s => 'abcdefgh'[file(s)]+(8-(s>>4));
const uci = m => square(m.from)+square(m.to)+(m.promotion || '');

function pieces(b,c,type) {
  const found=[];
  for (let i=0;i<120;i++) {
    if (i & 0x88) continue;
    const p=b._board[i];
    if (p && p.color===c && p.type===type) found.push(i);
  }
  return found;
}

// Explicit rank and file walks independent of the Rust attack tables.
function supports(b,c,r,q) {
  const h = homeRank(r,c);
  if (h<2 || h>5 || homeRank(q,c)<=h) return false;
  const vertical=c==='w'?16:-16;
  const pivot=(r&112)+file(q);
  for (let i=q+vertical;i!==pivot;i+=vertical) if (b._board[i]) return false;
  if (r===pivot) return true;
  const step=pivot>r?1:-1;
  for (let i=r+step;i!==pivot;i+=step) if (b._board[i]) return false;
  return !b._board[pivot];
}

function position(b) {
  const c=b.turn();
  const k=b._kings[c==='w'?'b':'w'];
  const near=pieces(b,c,'q').filter(q=>homeRank(q,c)>=4 &&
      Math.abs(file(k)-file(q))<=2 && Math.abs((k>>4)-(q>>4))<=2);
  const rooks=pieces(b,c,'r');
  if (!near.length || !rooks.length) return {eligible:false,active:false,options:[]};
  const aligned = r=>near.some(q=>supports(b,c,r,q));
  const active=rooks.some(aligned);
  const options=[];
  for (const m of b._moves({piece:'r'})) {
    if (m.captured || homeRank(m.from,c)>1 || m.piece!=='r') continue;
    b._makeMove(m);
    try { if (aligned(m.to)) options.push(uci(m)); }
    finally { b._undoMove(); }
  }
  return {eligible:true,active,options:options.sort()};
}

function audit(sources,read) {
  const stats=()=>({turns:0,eligible:0,active:0,opportunities:0,choices:0,played:0,gamesWithOptions:0,gamesWithLift:0});
  const result={games:0,Crownforge:stats(),Stockfish:stats(),lifts:[],testCases:[]};
  const digests=new Set();
  for (const item of sources) {
    const raw=read(item.pgn);
    assert.equal(digest(raw),item.digest);
    assert(!digests.has(item.digest));
    digests.add(item.digest);
    const games=raw.trim().split(/\n\s*\n(?=\[Event )/g);
    assert.equal(games.length,item.pairs*2);
    for (const pgn of games) {
      const game = new Chess();
      game.loadPgn(pgn);
      const h=game.getHeaders();
      assert.equal(h.OpeningPlies,'16');
      const white=h.White.startsWith('gma-engine-');
      assert.equal(white? h.Black:h.White,'Stockfish 19 ('+item.sha.slice(0,12)+')');
      const b=new Chess();
      const found=new Set(), played=new Set();
      const history=game._history.map(o=>o.move);
      for (let i=0;i<history.length;i++) {
        const m=history[i];
        if (i>=16) {
          const player=white===(i%2===0)?'Crownforge':'Stockfish';
          const s=result[player];
          const {eligible,active,options}=position(b);
          s.turns++;
          s.eligible+=Number(eligible);
          s.active+=Number(active);
          if (options.length) {
            if (player==='Crownforge') {
              result.testCases.push({source:item.pgn,round:Number(h.Round),
                color:b.turn(),ply:i+1,move:uci(m),fen:b.fen(),options});
            }
            s.opportunities++;
            s.choices+=options.length;
            found.add(player);
            if (options.includes(uci(m))) {
              s.played++;
              played.add(player);
              result.lifts.push({source:item.pgn,round:Number(h.Round),player,
                 ply:i+1,move:uci(m),fen:b.fen(),options});
            }
          }
        }
        b._makeMove(m);
      }
      assert.equal(b.fen(),game.fen());
      for (const side of found) result[side].gamesWithOptions++;
      for (const side of played) result[side].gamesWithLift++;
      result.games++;
    }
  }
  return result;
}

// Verify uniqueness of mate in two using legal replies and counterexamples.
function diagram(squares,defender='p') {
  if(new Set(squares).size!==squares.length) return null;
  const occupied=Array(64).fill('1');
  const pieces='kKQR'+defender;
  assert.equal(pieces.length,squares.length);
  for (let i=0;i<squares.length;i++) occupied[squares[i]^56]=pieces[i];
  const fen=occupied.join('').match(/.{8}/g).map(s=>s.replace(/1+/g,r=>String(r.length))).join('/')+' w - - 0 1';
  const b=new Chess(fen);
  return b.inCheck()||b.isAttacked(square(b._kings.b),'w')?null:b;
}
function child(b,m,f){
  b._makeMove(m);
  try {return f();}
  finally {b._undoMove();}
}
function finish(b) {
  for (const m of b._moves()) {
    if (child(b,m,()=>b.inCheck()&&!b._moves().length)) return uci(m);
  }
  return false;
}
function strategy(b,m) {
  return child(b,m,()=>{
    const replies=b._moves();
    if(!replies.length) return b.inCheck()?{}:false;
    const record={};
    for(const r of replies){
      const mate=child(b,r,()=>finish(b));
      if(!mate)return false;
      record[uci(r)]=mate;
    }
    return record;
  });
}
function unique(b) {
  const opt=position(b).options;
  if(!opt.length)return false;
  const choices=b._moves();
  let key,answer;
  const candidates=choices.filter(m=>m.piece==='r' && opt.includes(uci(m)) && child(b,m,()=>!b.inCheck()));
  if(!candidates.length||finish(b))return false;
  for(const m of candidates){
    const line=strategy(b,m);
    if(line){
      if(key)return false;
      key=m;
      answer=line;
    }
  }
  if (!key)return false;
  for(const m of choices) if(!candidates.includes(m)&&strategy(b,m))return false;
  return {fen:b.fen(),key:uci(key),answer};
}

function enumerate(bk) {
  const results={bk,placements:0,legal:0,records:[]};
  for (let q=40;q<56;q++) {
    if (Math.abs(file(bk)-file(q))*(7-(q>>3))!==2) continue;
    for (let pawn=40;pawn<56;pawn++) {
      if (Math.abs(file(bk)-file(pawn))>1 || pawn===q) continue;
      for (let rook=0;rook<16;rook++) for (let wk=0;wk<64;wk++) {
        const squares=[bk,wk,q,rook,pawn];
        if (new Set(squares).size<5)continue;
        results.placements++;
        const board=diagram(squares);
        if(!board)continue;
        results.legal++;
        const proof=unique(board);
        if(proof)results.records.push({squares,...proof});
      }
    }
  }
  return results;
}

function firstDifferences(sources,read) {
  const choices=[];
  const totals={};
  const seen=new Set();
  function classify(b,m) {
    const c=m.color;
    const dest=square(m.to), from=square(m.from);
    const opp=c==='w'?'b':'w';
    const plain=m.piece==='p' && !m.captured;
    const result={
      pawn: m.piece==='p', centralPush:plain && [3,4].includes(file(m.to)),
      wingPush:plain && [0,1,6,7].includes(file(m.to)),
      developsMinor: (m.piece==='n'||m.piece==='b') && homeRank(m.from,c)===0 && homeRank(m.to,c)>0,
      knight:m.piece==='n',bishop:m.piece==='b',rook:m.piece==='r',queen:m.piece==='q',
      king:m.piece==='k',castles:m.piece==='k' && Math.abs(file(m.from)-file(m.to))===2,
      capture:!!m.captured, pawnCapture:m.captured==='p',
      savesAttackedPiece: m.piece!=='p' && b.isAttacked(from,opp),
      intoHalf: homeRank(m.to,c)>=4,
    };
    b._makeMove(m);
    try {
      result.check=b.inCheck();
      result.attacked=b.isAttacked(dest,opp);
      result.unguarded=result.attacked&&!b.isAttacked(dest,c);
      result.hitsNonPawn=pieces(b,opp,'q').concat(pieces(b,opp,'r'),pieces(b,opp,'b'),pieces(b,opp,'n'))
        .some(s=>b.attackers(square(s),c).includes(dest));
      result.pawnThreat=m.piece==='p'&&result.hitsNonPawn;
      result.kingOnCentralFile=[3,4].includes(file(b._kings[c]));
      return result;
    } finally { b._undoMove(); }
  }
  for(const item of sources) {
    const raw=read(item.pgn);
    assert.equal(digest(raw),item.digest);
    const games=raw.trim().split(/\n\s*\n(?=\[Event )/g);
    assert.equal(games.length,item.pairs*2);
    for(let i=0;i<games.length;i+=2) {
      const pair=games.slice(i,i+2).map(pgn=>{
        const g=new Chess();g.loadPgn(pgn);
        return {white:g.getHeaders().White.startsWith('gma-engine-'),round:g.getHeaders().Round,
          list:g._history.map(o=>o.move)};
      }).sort((a,b)=>Number(b.white)-Number(a.white));
      assert(pair[0].white&&!pair[1].white&&pair[0].round===pair[1].round);
      const [a,b]=pair.map(g=>g.list);
      const board=new Chess();
      let j=0;
      while(j<a.length && j<b.length && uci(a[j])===uci(b[j])) {
        board._makeMove(a[j]);j++;
        if(j===16) {
          const opening=board.fen().split(' ').slice(0,4).join(' ');
          assert(!seen.has(opening));
          seen.add(opening);
        }
      }
      assert(j>=16 && j<a.length && j<b.length);
      const [cf,sf]=j%2===0?[a[j],b[j]]:[b[j],a[j]];
      const ca=classify(board,cf),sa=classify(board,sf);
      for(const k of Object.keys(ca)) {
        const row=totals[k]??={Crownforge:0,Stockfish:0,both:0};
        row.Crownforge+=Number(ca[k]);row.Stockfish+=Number(sa[k]);row.both+=Number(ca[k]&&sa[k]);
      }
      choices.push({source:item.pgn,round:Number(pair[0].round),ply:j+1,
        fen:board.fen(),Crownforge:uci(cf),Stockfish:uci(sf)});
    }
  }
  return {pairs:choices.length,firstTurn:choices.filter(x=>x.ply===17).length,totals,choices};
}

function enrich(shards,piece) {
  const visited=new Set();
  const results={piece,placements:0,legal:0,records:[]};
  for (const {squares:seed} of shards.flatMap(shard=>shard.records)) {
    for (let defender=piece==='p'?8:0;defender<(piece==='p'?56:64);defender++) {
      if(seed.includes(defender))continue;
      const squares=[...seed,defender];
      const tag=piece==='p' ? [...seed.slice(0,4),Math.min(seed[4],defender),Math.max(seed[4],defender)].join('/') : squares.join('/');
      if(visited.has(tag))continue;
      visited.add(tag);
      results.placements++;
      const board=diagram(squares,'p'+piece);
      if (!board)continue;
      assert.equal(board.fen().split(' ')[0].replace(/[^a-zA-Z]/g,'').length,6);
      assert.equal(board.get('abcdefgh'[defender%8]+(1+(defender>>3))).type,piece);
      results.legal++;
      const proof=unique(board);
      if (proof)results.records.push({squares,...proof});
    }
  }
  return results;
}
const cmd=process.argv[2];
if (cmd==='defenders') {
  const shards=JSON.parse(read('diagrams.json'));
  console.log(JSON.stringify([...('pnbrq')].map(kind=>enrich(shards,kind)),null,2));
} else if (cmd==='choices') {
  const sources=JSON.parse(read('sources.json'));
  console.log(JSON.stringify(firstDifferences(sources,path=>read('../'+path)),null,2));
} else if (cmd==='games') {
  const sources=JSON.parse(read('sources.json'));
  console.log(JSON.stringify(audit(sources,path=>read('../'+path)),null,2));
} else if (cmd==='prove') {
  const records=JSON.parse(read('diagrams.json'));
  const seen=new Set();
  let count=0,branches=0;
  for (const shard of records) {
    for (const row of shard.records) {
      const [bk,wk,q,r,p]=row.squares;
      assert(bk===shard.bk && bk>=56 && bk<60 && wk>=0 && wk<64 && r>=0 && r<16);
      assert(q>=40 && q<56 && Math.abs(file(bk)-file(q))*(7-(q>>3))===2);
      assert(p>=40 && p<56 && Math.abs(file(bk)-file(p))<=1);
      const b=diagram(row.squares);
      assert(b && b.fen()===row.fen && !seen.has(row.fen));
      seen.add(row.fen);
      assert.deepEqual(unique(b),{fen:row.fen,key:row.key,answer:row.answer});
      count++;
      branches+=Object.keys(row.answer).length;
    }
  }
  console.log(JSON.stringify({count,branches}));
} else {
  assert.equal(cmd,'generate');
  console.log(JSON.stringify([56,57,58,59].map(enumerate),null,2));
}
