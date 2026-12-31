import {Chess} from '../../assets/chess.mjs';

const values = {p:1, n:3, b:3, r:5, q:9, k:0};
const names = {p:'pawn', n:'knight', b:'bishop', r:'rook', q:'queen', k:'king'};
export const colors = {w:'White',b:'Black'};
export const mark = r => r.number+' '+r.san;
export const signed = n => (n>0?'+':'')+n;

function material(fen) {
  let total=0;
  for(const c of fen.split(' ')[0]){
    const piece=c.toLowerCase();
    if(piece in values) total+=values[piece]*(piece===c?-1:1);
  }
  return total;
}

// Use the post-move position for both the material balance and the player's
// clock. Missing timestamps are gaps, never zero seconds or estimates.
export function measure(rows,comments={},ending) {
  return rows.map((row,i)=>{
    let after=rows[i+1]?.fen;
    if(!after){
      const g=new Chess(row.fen);
      g.move(row.played);
      after=g.fen();
    }
    const clock=comments[after]?.match(/\[%clk\s+(\d+:[0-5]\d:[0-5]\d(?:\.\d+)?)\]/)?.[1];
    const seconds=clock?.split(':').reduce((n,x)=>60*n+Number(x),0);
    const scored=Number.isFinite(row.quality);
    // Mate scores in Game Review use a ±100 sentinel, not centipawns.
    const numeric=scored && [row.before,row.after].every(v=>Number.isFinite(v)&&Math.abs(v)<100)
      && !/[M#]|[01]–[01]/.test(row.beforeText+row.afterText);
    const evaluation=row.afterText==='½–½'?0:row.after;
    const cp=numeric?Math.max(0,Math.round(100*(row.before-evaluation)*(row.side==='w'?1:-1))):null;
    const phase=ending(row)?'Endgame':+row.turn<=10?'Opening':'Middlegame';
    return {i,row,phase,scored,cp,clock,seconds,evaluation,balance:material(after)};
  });
}

export function summarize(points,side) {
  const all=points.filter(p=>p.row.side===side);
  const rated=all.filter(p=>p.scored);
  const numeric=rated.filter(p=>p.cp!=null);
  const mean=(a,fn)=>a.length?a.reduce((n,p)=>n+fn(p),0)/a.length:null;
  return {
    moves:all.length, decisions:rated.length,
    accuracy:mean(rated,p=>p.row.quality),
    loss:mean(numeric,p=>p.cp),
    best:rated.filter(p=>p.row.played===p.row.bestU).length,
    checks:all.filter(p=>/[+#]$/.test(p.row.san)).length,
    captures:all.filter(p=>p.row.san.includes('x')).length,
    flagged:all.filter(p=>p.row.needsReview).length,
    low:all.filter(p=>p.seconds<=30).length,
    clocks:all.filter(p=>p.clock).length
  };
}

function purpose(game,m) {
  const who=names[m.promotion||m.piece];
  if(game.isCheckmate())return 'delivers checkmate. The king has no legal escape';
  if(game.isStalemate())return 'leaves no legal move and draws by stalemate';
  if(m.promotion)return 'turns the pawn into a '+who+' on '+m.to;
  if(m.san.startsWith('O-O'))return 'castles and activates the rook on '+(m.to[0]==='g'?'f':'d')+m.to[1];
  if(m.captured){
    const gain='takes the '+names[m.captured]+(m.flags.includes('e')?' en passant':' on '+m.to);
    if(game.inCheck())return gain+' with check';
    const trade=game.moves({verbose:true}).find(x=>x.to===m.to&&x.captured);
    return gain+(trade?'. Consider the recapture '+trade.san:' without allowing an immediate recapture');
  }
  if(game.inCheck())return 'checks the king and forces a response';
  const targets=game.board().flat().filter(p=>p && p.color!==m.color && p.type!=='p' &&
    game.attackers(p.square,m.color).includes(m.to)).sort((a,b)=>values[b.type]-values[a.type]);
  if(targets.length) return 'attacks the '+names[targets[0].type]+' on '+targets[0].square+
    (targets[1]?' and the '+names[targets[1].type]+' on '+targets[1].square:'');
  const centers=['d4','e4','d5','e5'].filter(s=>game.attackers(s,m.color).includes(m.to));
  if(centers.length)return 'puts pressure on '+centers.join(' and ')+' in the center';
  if(m.piece==='p' && /^[de][45]$/.test(m.to))return 'takes space in the center';
  if('nb'.includes(m.piece) && m.from[1]===(m.color==='w'?'1':'8'))return 'develops the '+who+' to '+m.to;
  return 'brings the '+who+' to '+m.to;
}

export function guidance(row,style,mode='played',branch=-1) {
  const board=new Chess(row.fen);
  const player=colors[row.side];
  if(mode==='before')return player+' to move. Look for a check, a capture or a threat. Which reply would be hardest to meet?';
  if(mode==='reply' && row.refutation){
    board.move(row.played);
    const reply=board.move(row.refutation);
    return 'After '+row.san+', '+reply.san+' '+purpose(board,reply)+'. Compare that with '+row.best+'.';
  }
  if(mode==='best'&&branch>=0){
    let move;
    for(const s of row.line.slice(0,branch+1))move=board.move(s);
    return colors[move.color]+' plays '+move.san+'. This '+purpose(board,move)+'. '+
      (row.line[branch+1]?'Now calculate '+row.line[branch+1]+'.':'That’s the end of this line.');
  }
  const best=board.move(row.bestU);
  const chosen=row.played===row.bestU;
  let idea=best.san+' '+purpose(board,best)+'.';
  const alternative=new Chess(row.fen);
  alternative.move(row.played);
  const reply=!chosen&&row.refutation?alternative.move(row.refutation):null;
  const danger=reply?row.san+' allows '+reply.san+', which '+purpose(alternative,reply)+'. ':'';
  if(reply?.san.endsWith('#')&&!board.isGameOver()&&!board.moves().some(s=>s.endsWith('#'))){
    idea=best.san+' prevents mate in one and '+purpose(board,best)+'.';
  }
  const line=row.line.slice(1,3);
  const follow=line.length===2?' If '+line[0]+', look at '+line[1]+'.':line.length?' Test the reply '+line[0]+'.':'';
  if(style===1) return (chosen?'Strong choice. ':danger||'Compare '+row.san+' with '+best.san+'. ')+idea+follow;
  if(style===2) return player+' · '+row.beforeText+' → '+row.afterText+' after '+row.san+'. '+
    (chosen?'Top choice. ':danger)+idea+(line.length?' Try '+row.line.slice(0,4).join(' ')+'.':'');
  if(style===3) return (reply?'Spot the trap? '+danger:chosen?'You found it! ':'Time for a second look. ')+idea+
    (line.length?' Can you see why '+line[0]+' is a candidate reply?':'');
  return (chosen?'Nicely played. ':danger||'Let’s compare '+row.san+' with another idea. ')+idea+
    (reply?' Replay both moves and check the opponent’s options.':follow);
}

// Legal replies, not a claim that a capture will win material after deeper play.
export function scan(row,move) {
  const game=new Chess(row.fen);
  const played=game.move(move);
  if(game.isGameOver())return game.isCheckmate()?'Checkmate. No legal reply.':'Draw. No continuation needed.';
  const replies=game.moves({verbose:true});
  const mate=replies.find(m=>m.san.endsWith('#'));
  if(mate)return colors[game.turn()]+' can end the game with '+mate.san+'.';
  const checks=replies.filter(m=>m.san.endsWith('+'));
  const captures=replies.filter(m=>m.captured).sort((a,b)=>values[b.captured]-values[a.captured]);
  const loose=captures.find(m=>!game.isAttacked(m.to,played.color));
  const list=moves=>moves.slice(0,3).map(m=>m.san).join(', ')+(moves.length>3?'…':'');
  if(loose)return loose.san+' targets the '+names[loose.captured]+'. No other piece of the same color guards '+loose.to+'.';
  if(checks.length)return 'Check the forcing '+(checks.length===1?'reply ':'replies ')+list(checks)+'.';
  if(captures.length)return 'Calculate the trade after '+captures[0].san+' before moving on.';
  if(game.inCheck())return 'Only '+replies.length+' legal '+(replies.length===1?'reply':'replies')+' to check. Try '+list(replies)+'.';
  return 'No immediate checks or captures for '+colors[game.turn()]+'. Compare piece activity.';
}

// Convert notation to words for device speech. Only the generated explanation
// is passed in, never user-supplied PGN tags, annotations or avatar names.
export function spoken(text){
  return text.replace(/\bO-O(-O)?([+#]?)/g,(_,long,end)=>
    'castle '+(long?'queenside':'kingside')+suffix(end))
    .replace(/\b([KQRBN]?)([a-h1-8]?)(x?)([a-h])([1-8])(?:=([QRBN]))?([+#]?)(?!\w)/g,
      (_,piece,from,capture,file,rank,promote,end)=>
        (piece?names[piece.toLowerCase()]+' ':'')+(from?from.toUpperCase()+' ':'')+
        (capture?'takes ':'')+file.toUpperCase()+' '+rank+
        (promote?' promotes to '+names[promote.toLowerCase()]:'')+suffix(end))
    .replaceAll('→',' to ').replaceAll('−',' minus ').replace(/M(\d+)/g,'mate in $1');
}
function suffix(end){return end==='#'?', checkmate':end==='+'?', check':''}
