import {Chess} from './assets/chess.mjs';
export const lessons=[
 [
  "first-capture",
  "Take an undefended queen",
  100,
  "Material",
  "6k1/8/8/3q4/8/8/3R4/6K1 w - - 0 1",
  "d2d5",
  "Your rook can travel along a file until it reaches another piece. Scan up the d-file. Which enemy piece has no defender?",
  "The rook takes the queen on d5. The black king is too far away to recapture. Before taking, always look for a second attacker behind your target.",
  "What makes the capture safe?",
  "No black piece can recapture",
  "A rook is worth more than a queen"
 ],
 [
  "castle",
  "Castle into safety",
  400,
  "Safety",
  "r1bqkbnr/pppp1pp1/2n4p/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
  "e1g1",
  "The bishop and knight have left the kingside. Check the king’s starting square, the square it crosses and the landing square. Move the king two squares toward the rook.",
  "The king goes to g1 and the rook comes to f1. The path is empty and no square on the king’s route is attacked.",
  "Which condition rules out castling?",
  "The king would cross an attacked square",
  "The rook is under attack"
 ],
 [
  "back-rank",
  "Seal the back rank",
  600,
  "Mate",
  "6k1/5ppp/8/8/8/8/4R3/6K1 w - - 0 1",
  "e2e8",
  "Look at the three pawns around the black king. They stop it stepping forward. Which rook check also covers both sideways escapes?",
  "The rook controls the eighth rank. Black has no piece that can take it or interpose, and the pawns block every flight square.",
  "Why is this mate?",
  "The rook covers the rank and the pawns block the exits",
  "Every rook check is mate"
 ],
 [
  "knight-fork",
  "Save a draw with a fork",
  800,
  "Fork",
  "3r3k/8/4K3/4N3/8/8/8/8 w - - 0 1",
  "e5f7",
  "A knight can check and attack a rook at the same time. Find a checking square protected by the white king that also attacks d8.",
  "Nf7+ attacks h8 and d8. The king must move and cannot defend the rook. After Nxd8 only the knight and two kings remain, so the game is drawn.",
  "What does this fork achieve?",
  "A draw by insufficient material after Nxd8",
  "A forced win for White"
 ],
 [
  "remove-guard",
  "Remove the guard",
  1000,
  "Material",
  "6k1/5ppp/8/8/3q4/5n2/6BK/R2R4 w - - 0 1",
  "g2f3",
  "Black’s knight checks your king and guards the queen on d4. Capture the checking piece with your bishop, then look up the d-file.",
  "Bxf3 ends the check. The rook on d1 attacks the queen, and the rook on a1 protects d1. Black can move the queen, so count only the knight you already won.",
  "What did White win immediately?",
  "A knight",
  "The queen as well as the knight"
 ],
 [
  "promotion",
  "Avoid a stalemate",
  1200,
  "Endgame",
  "8/k1P5/2K5/8/8/8/8/8 w - - 0 1",
  "c7c8r",
  "A queen would cover the eighth rank and the diagonal through b7 to a6. The white king already controls b6 and b7. Promote to a piece that wins while leaving Black an escape.",
  "A rook controls a8 and b8 but leaves a6 free. After Ka6, White can force mate with king and rook. A queen would stalemate immediately.",
  "Which escape keeps the game going?",
  "Ka6",
  "Ka8"
 ],
 [
  "deflection",
  "Remove the back-rank defender",
  1400,
  "Mate",
  "4r1k1/5ppp/8/8/8/8/4Q3/4R1K1 w - - 0 1",
  "e2e8",
  "A rook guards Black’s back rank. Your queen stands in front of a rook on the same file. Capture the defender with check.",
  "Qxe8 is mate. The rook supports the queen along the e-file, and the pawns take away the king’s escape squares.",
  "What stops the king from stepping to h8?",
  "The queen controls the entire rank",
  "White’s king controls h8"
 ],
 [
  "black-counter",
  "Counterattack with Black",
  1600,
  "Fork",
  "6k1/8/8/8/3n4/8/7R/4K3 b - - 0 1",
  "d4f3",
  "Study the position from Black’s side. The white king and rook are exposed. Find a knight check that also attacks the rook.",
  "Nf3+ attacks e1 and h2. The king must move, and the rook cannot block a knight check. Taking the rook then leaves a drawn ending.",
  "What does a knight check prevent?",
  "Blocking the check",
  "Moving the king"
 ],
 [
  "underpromotion",
  "Promote with tempo",
  1800,
  "Fork",
  "8/1P1k4/r7/8/8/8/8/6K1 w - - 0 1",
  "b7b8n",
  "Look for a promotion that checks the king on d7 and attacks the rook on a6. The most valuable piece is not always the one that checks.",
  "A knight on b8 attacks a6 and d7. The king must respond to check. This exercise tests a specific fork, not a claim that every other promotion loses.",
  "Why choose a knight for the exercise?",
  "Only the knight attacks d7 and a6 from b8",
  "A queen cannot be promoted on b8"
 ],
 [
  "smother",
  "Finish a smothered mate",
  2000,
  "Mate",
  "6rk/6pp/7N/8/8/8/8/6K1 w - - 0 1",
  "h6f7",
  "The king on h8 is surrounded by friendly pieces. A line check can be blocked, but a knight can jump over the blockade. Find the finish.",
  "Nf7 is mate. Neither pawn attacks f7 and the rook cannot take the knight. All adjacent squares are occupied by Black.",
  "Which defensive resource is missing?",
  "An escape square or a capture of the knight",
  "A way to interpose the rook"
 ]
].map(([slug,title,rating,theme,fen,uci,prompt,why,question,right,wrong])=>
  ({slug,title,rating,theme,fen,uci,prompt,why,question,right,wrong}));

export function play(game,u){
  if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u))return null;
  try{return game.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]})}catch{return null}
}
export function nextRecord(old,clean,now){
  const stage=clean?Math.min(5,(old?.stage||0)+Number(!old||old.due<=now)):0;
  return {stage,misses:(old?.misses||0)+Number(!clean),due:clean&&old?.due>now?old.due:
    now+[10/1440,1,3,7,14,30][stage]*86400000};
}
export function extract(rows,side,depth){
  const own=rows.filter(r=>r.side===side),seen=new Set(),cards=[];
  for(const r of own.filter(r=>r.loss>=.65&&r.bestU!==r.played).sort((a,b)=>b.loss-a.loss)){
    if(cards.length===5)break;
    try{
      const g=new Chess(r.fen),key=g.fen().split(' ').slice(0,4).join(' ');
      if(g.turn()!==side||seen.has(key)||g.moves().length<2)continue;
      const played=play(new Chess(r.fen),r.played),best=play(g,r.bestU);
      if(!best||!played)continue;
      seen.add(key);
      const forks=new Set(g.board().flat().filter(p=>p&&p.color!==side&&'kqr'.includes(p.type)&&g.attackers(p.square,side).includes(best.to)).map(p=>p.square));
      const theme=g.isCheckmate()?'Mate':forks.size>=2?'Fork':best.promotion?'Endgame':best.captured?'Material':best.isKingsideCastle()||best.isQueensideCastle()?'Safety':g.isCheck()?'Checks':'Planning';
      const line=(r.line||[]).slice(0,5).join(' ');
      const why='You played '+played.san+'. Crownforge preferred '+best.san+' at depth '+depth+'. '+(g.isCheckmate()?'This ends the game.':forks.size>=2?'The move attacks '+[...forks].join(' and ')+'.':best.captured?'Look at the material recovered on '+best.to+'.':g.isCheck()?'The opponent must answer the check.':'Compare the opponent’s next forcing move in both lines.')+(line?' Engine line · '+line:'');
      cards.push({slug:'game:'+key,theme,title:'Move '+r.number+' · '+theme,fen:r.fen,uci:r.bestU,why,prompt:'Reconstruct the engine’s first choice. Other moves may also be playable.',question:'Which move did the engine prefer at this depth?',right:best.san,wrong:played.san});
    }catch{continue}
  }
  const count=own.filter(r=>r.loss>=.65).length;
  return {cards,summary:(side==='w'?'White':'Black')+' · '+own.length+' moves reviewed · '+count+' with an evaluation loss of at least 0.65 pawn units.'+(cards.length?' Revisit move '+cards[0].title.slice(5)+'. '+cards[0].why:' No new practice positions selected.')};
}
export function plan(state,rating,now){
  const all=[...state.cards,...lessons],score=x=>state.progress[x.slug],weights={};
  for(const c of all)weights[c.theme]=(weights[c.theme]||0)+Number(state.cards.includes(c))+Math.min(4,score(c)?.misses||0);
  const priority=x=>score(x)?.due<=now?0:!score(x)&&state.cards.includes(x)?1:!score(x)?2:3;
  const result=all.sort((a,b)=>priority(a)-priority(b)||(priority(a)===0||priority(a)===3?score(a).due-score(b).due:
    weights[b.theme]-weights[a.theme]||Math.abs(a.rating-rating)-Math.abs(b.rating-rating)));
  return result;
}
