import {Chess} from './assets/chess.mjs';
import {chapter,append} from './studio-tree140.js';
import {sections} from './courses.js?v=83';
import {personalOnly} from './notebooks140.js';

// Move numbers and the halfmove clock do not affect opening choices.
// Retain castling rights, side to move and legally usable en passant.
const pos=fen=>fen.split(' ').slice(0,4).join(' ');
export function bookIndex(lines,docs,side){
  const book=new Map();
  function remember(fen,san,name){
    const key=pos(fen);
    if(!book.has(key))book.set(key,new Map());
    book.get(key).set(san,name);
  }
  for(const l of lines){
    if(l.side!==side)continue;
    try{
      const g=new Chess();g.loadPgn(l.pgn);
      for(const m of g.history({verbose:true}))remember(m.before,m.san,l.name);
    }catch{}
  }
  for(const doc of docs){
    for(const c of doc.chapters||[]){
      try{
        const g=new Chess(c.fen);
        function visit(node,n){
          if(n>=100)return;
          const fen=g.fen();
          for(const k of node.kids||[]){
            let m;
            try{m=g.move(k.san)}catch{continue}
            remember(fen,m.san,doc.title);visit(k,n+1);g.undo();
          }
        }
        visit(c.root,0);
      }catch{}
    }
  }
  return book;
}
export function compareOpening(book,all,side){
  let first,matched=0,last=-1,back=-1;
  for(const [i,m] of all.slice(0,100).entries()){
    const options=book.get(pos(m.fen));
    if(!options)continue;
    if(options.has(m.san)){
      if(first&&back===-1)back=i;
      matched++;last=i;continue;
    }
    if(!first)first={i,m,own:m.side===side,options:[...options.keys()],name:[...new Set(options.values())].slice(0,3).join(', ')};
  }
  return {first,back,matched,last};
}
export function bookQuiz({m,options}){
  const c=chapter('Recall your preparation',m.fen);
  c.root.question='Which move did you prepare here?';
  for(const move of options)append(c.root,move).note='In the game you played '+m.san+'. You can compare the two ideas with the coach.';
  return {title:'Repertoire check',folder:'Repertoire',chapters:[c]};
}

// Only train an uninterrupted legal principal variation. Never replay the
// actual losing reply as part of the proposed improvement.
export function puzzleSet(cards,day,theme='',take=5){
  const ranks=c=>Number.isInteger(c.dueDay)&&c.dueDay<=day?0:!c.solved?1:2;
  const seen=new Set(),items=[];
  const ranked=cards.filter(c=>!theme||c.theme===theme).sort((a,b)=>ranks(a)-ranks(b)||
    (ranks(a)===0?a.dueDay-b.dueDay:0));
  for(const card of ranked){
    try{
      const {fen,bestU,san,line}=card,g=new Chess(fen),key=pos(g.fen());
      if(typeof bestU!=='string'||!/^([a-h][1-8]){2}[qrbn]?$/.test(bestU))continue;
      const move=g.move(bestU);
      if(seen.has(key)||san===move.san)continue;
      const play=[move.san];
      if(line?.[0]===move.san||line?.[0]===bestU){
        for(const step of line.slice(1,5)){
          if(g.isGameOver()||typeof step!=='string'||step==='--')break;
          try{const reply=g.move(step);if(reply.san==='--')break;play.push(reply.san)}catch{break}
        }
      }
      if(play.length%2===0)play.pop();
      const c=chapter('Move '+fen.split(' ')[5]+' · '+(fen.split(' ')[1]==='w'?'White':'Black'),fen,play);
      let n=c.root;
      for(let i=0;i<play.length;i+=2){
        n.question=i?'After '+play[i-1]+', how would you continue?':'Find the move Crownforge preferred in your game.';
        n.kids[0].note=(i?'':('You played '+san+'. '+card.theme+'. '))+
          (i+1<play.length?'The engine expects '+play[i+1]+'. Find your next move.':'Line complete. Compare the alternatives with your coach.');
        n=n.kids[0].kids[0];
      }
      items.push({c,card,steps:(play.length+1)/2,rank:ranks(card)});
      seen.add(key);if(items.length>=take)break;
    }catch{}
  }
  return items;
}
export function checkPuzzle(items,complete){
  const progress=items.map(()=>({answers:new Set(),assisted:false}));
  return ({chapterIndex,success,fen})=>{
    const state=progress[chapterIndex],item=items[chapterIndex];
    if(!item||state.answers.has(fen)||state.answers.size>=item.steps)return;
    state.answers.add(fen);if(!success)state.assisted=true;
    if(state.answers.size===item.steps)return complete(item.card,state.assisted);
  };
}

// Keep compact, source-deduplicated metrics in the existing player backup.
// A repeat review replaces the first measurement without changing its date.
const finite=Number.isFinite;
export function archive(previous,memory,ratings,now){
  const cutoff=now-729,old=previous?.games||[];
  const bySource=new Map(old.filter(r=>r[1]>=cutoff&&r[1]<=now).map(r=>[r[0],r]));
  const games=personalOnly(memory,memory);
  for(const r of games){
    if(!r.source||!r.all?.n||!finite(r.day)||r.day<cutoff||r.day>now)continue;
    const row=[r.source,bySource.get(r.source)?.[1]??r.day,r.blunders||0];
    for(const group of [r.all,r.opening,r.endgame]){
      row.push(group?.n||0,group?.score||0);
    }
    if(row.slice(1).every(finite))bySource.set(r.source,row);
  }
  const weeks={...previous?.weeks};
  for(const [key,v] of Object.entries(ratings))if(finite(v))weeks[key]=v;
  for(const key in weeks)if(key*7<cutoff-3)delete weeks[key];
  return {weeks,games:[...bySource.values()].sort((a,b)=>b[1]-a[1]).slice(0,2000)};
}
export function stats(rows,now,days){
  const games=rows.filter(r=>r[1]<=now&&r[1]>now-days);
  function average(i){
    const n=games.reduce((s,r)=>s+r[i],0);
    return n?Math.round(games.reduce((s,r)=>s+r[i]*r[i+1],0)/n):null;
  }
  return {count:games.length,accuracy:average(3),opening:average(5),endgame:average(7),
    blunders:games.length?Math.round(10*games.reduce((s,r)=>s+r[2],0)/games.length)/10:null};
}

// Curated from the Academy's CC0 Lichess pack p103-e78a68cba8c7.
// Keep puzzle IDs for attribution and the Academy's one-time solve credit.
export const master=[["KqDFI","r1q2rk1/5pp1/pR3n1p/3R4/2PQ4/4B3/6PP/6K1 w - - 5 28",["b6f6","g7f6","e3h6","c8e6","h2h3","f8e8","g1h2"],2929,"deflection"],["Kc4kC","r1b2rk1/pp3p1p/2n2P2/2bp4/8/3B1N2/Pq3PPP/R2Q1RK1 w - - 0 15",["f3d4","h7h6","d1h5","b2d2","d4f5","c8f5","h5f5","d2d3","f5d3"],2915,"clearance"],["KgulL","r3nrk1/2qbbppp/4p3/3pP1P1/p1pP3P/p1P1PQB1/1PBN4/R4RK1 w - - 0 21",["c2h7","g8h7","f3h5","h7g8","f1f7","f8f7","g5g6","e8f6","g6f7","g8f8","h5g6"],2916,"discoveredAttack"],["Kb9ZD","3b4/8/2K1k3/2B2p1p/4pP1P/4P1P1/8/8 b - - 18 60",["d8a5","c5b6","a5d2","c6b5","e6d5","b6d4","d2e1"],2938,"quietMove"],["KbKfY","2r2k1r/1b5p/p3Qp1n/1p1p4/5q2/1P4R1/P1P4P/2K3R1 w - - 0 26",["g3e3","f4e3","e6e3","h6f7","e3b6","b7c6","b6c5","f8e8","c5f2"],2975,"defensiveMove"],["Kj9wf","r1b1q1k1/p1p5/1p1p1rpR/1P1Pb3/P1P1PN2/6Q1/5R2/6K1 w - - 1 30",["g3g5","e5d4","f4g6","d4f2","g1h2","f6g6","h6g6","e8g6","g5g6"],2922,"sacrifice"],["Kaviu","8/5p1p/p5p1/1p3kP1/P2p1P1P/1P3K2/2P5/8 b - - 0 35",["b5a4","b3a4","a6a5","f3e2","f5e6","e2d2","e6d6"],2991,"pawnEndgame"],["KiOd4","8/3k4/4pp2/pR1r2p1/2KP2P1/P6P/8/8 b - - 5 42",["d5b5","c4b5","f6f5","b5c4","d7c6","g4f5","e6f5","a3a4","c6d6"],2927,"rookEndgame"],["KeYwG","1k6/1p2r2p/3p1p2/2pP2p1/Q1P1nB2/2q4P/3N1PPK/8 w - - 0 28",["d2e4","e7e4","f4d6","b8c8","a4a7","c8d7","a7b6"],2931,"endgame"],["Kv0mV","5rk1/3b1p1p/p2p2P1/qp1P4/3r4/1Q6/P5PP/1R3RK1 w - - 0 24",["g6f7","f8f7","f1f7","g8f7","b1f1","f7g8","b3e3","d4g4","e3e7","a5b6","g1h1"],2988,"attraction"],["Oz1ls","5k1r/5Ppp/1q6/3p4/1p3R2/3Q4/Pb4PP/7K w - - 0 29",["d3d5","b2f6","f4e4","f6e7","d5d7","b6d8","d7d8","e7d8","e4e8","f8f7","e8h8"],2923,"skewer"],["Kg7UJ","5rk1/p4qpp/4p3/1p1bR1N1/3P2Q1/1P2P2P/P5P1/6K1 b - - 4 26",["f7f1","g1h2","h7h5","g4g3","d5g2","g3g2","f8f2","g2f2","f1f2"],2921,"pin"]];
export const topics=[
 ['Remove the guard','Identify the knight that protects the king. Calculate how taking it alters the pawn shield before committing your rook.'],
 ['Clear a diagonal','The knight on f3 blocks the queen. Find a square that opens the route from d1 to h5 and attacks the c6 knight.'],
 ['Break the king’s shelter','Calculate the bishop offer on h7. The second attacking wave depends on moving the g-pawn with tempo.'],
 ['Change diagonals','Find a route for the bishop to attack g3. Keep control of the entry squares while the king approaches.'],
 ['Defend with tempo','The queen on f4 is threatening your king. Identify a rook move that interrupts the attack while your queen covers the rook.'],
 ['Count the checks','Keep the pressure on g6. Calculate the bishop countercheck before choosing where to place your queen.'],
 ['Fix the queenside','Force the b-pawn away from its file. Work out which move will lock the a-pawns and free your king.'],
 ['Choose the pawn ending','Before trading rooks, calculate the pawn break on the opposite wing. Count how many tempi the white king needs to return.'],
 ['Open the diagonal','Use the knight to divert the rook. Look for a check that gains time for the queen to enter on the seventh rank.'],
 ['Final I · King hunt','Calculate through the exchanges and the opponent’s countercheck.'],
 ['Final II · Skewer','Work out which pieces must leave the back rank before your rook can enter.'],
 ['Final III · Coordination','Look for the most forcing move and calculate until the queens are exchanged or won.']
];
export const tiers=[...sections.map(s=>s.tier),'Master'];
const groupIds=i=>i===3?master.map((_,j)=>j):sections[i].groups.flatMap(g=>g[1]);
const key=(tier,id)=>tier===3?'master141'+master[id][0]:'unit'+id;
export function pathPlan(state,review,rating,override){
  const wins=state.wins||{},tries=state.tries||{};
  const finished=(t,id)=>!!wins[key(t,id)];
  const remaining=t=>groupIds(t).filter(i=>!finished(t,i));
  let base=rating<800?0:rating<1400?1:rating<2000?2:3;
  // Repeated misses without a clean solve trigger a foundation refresher.
  while(base>0&&remaining(base-1).length&&remaining(base).filter(i=>(tries[key(base,i)]?.errors||0)>=2).length>=2)base--;
  while(base<3&&!remaining(base).length)base++;
  const tier=tiers.includes(override)?tiers.indexOf(override):base;
  const ids=groupIds(tier),pending=remaining(tier);
  const weak=review.count>=2&&['opening','endgame'].filter(k=>review[k]!=null&&review[k]<review.accuracy)
    .sort((a,b)=>review[a]-review[b])[0];
  const preferred=weak==='opening'?[[1,2],[9,10],[31,32],[0,1,2]]:weak==='endgame'?[[3,4,5,7],[8,11,12],[13,14,16,17,33,34,35,36],[6,7,8]]:[];
  const score=i=>Math.min(6,tries[key(tier,i)]?.errors||0)+(preferred[tier]?.includes(i)?3:0);
  const todo=pending.filter(i=>tier!==3||i<9);
  const next=(todo.length?todo:pending).slice().sort((a,b)=>score(b)-score(a))[0]??ids[0];
  const reason=!pending.length?'All lessons passed. Try a refresher.':tier===3&&next>=9?'Final assessment. Solve each line without a miss.':
    tries[key(tier,next)]?.errors?'Retry a line you missed before moving on.':
    preferred[tier]?.includes(next)?'Your recent '+weak+' accuracy trails your overall accuracy.':tier!==base?'Your selected level.':'Based on rating and completed lessons.';
  return {tier,ids,pending,next,reason};
}
