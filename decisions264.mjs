import {Chess} from './assets/chess.mjs';

// Reserved for checks after a review. Never add these to daily practice pools.
export const catalog = [
  ["fm1","finish.mate","6k1/5ppp/8/8/8/8/2K5/3R4 w - - 0 1","Find an immediate checkmate.","Look along the back rank. The king’s own pawns take away its escapes.","The rook seals the last rank. The three pawns leave their king no flight square.","d1d8"],
  ["fm2","finish.mate","7k/4b3/8/8/8/5q2/6PP/7K b - - 0 1","End the game in one move.","Use the first rank to check while controlling the escape square.","The queen seals the first rank and the king’s own pawns block its escape.","f3f1 f3d1"],
  ["fm3","finish.mate","7k/5Q2/5K2/p7/1P6/8/8/8 w - - 0 1","Find mate in one.","Bring the queen close enough to touch the king’s escape squares.","The white king protects the queen and the queen covers both escape squares.","f7g7"],
  ["dm1","defend.mate","4r1k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1","Use a pawn to prevent mate on the next move.","Find a pawn move that makes room for the king.","Make room for the king before the rook comes down.","f2f3 f2f4 g2g3 g2g4 h2h3 h2h4"],
  ["dm2","defend.mate","7k/6pp/8/8/8/3B4/8/R5K1 b - - 0 1","Use a pawn to prevent mate on the next move.","One escape square is covered by the bishop. Open another.","Free g7. The bishop covers h7, so moving the h-pawn fails.","g7g6 g7g5"],
  ["dm3","defend.mate","r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 4 4","Stop every mate in one.","Two pieces are aiming at one weak square. Block, defend or move the king.","The queen and bishop threaten f7. Remove every immediate mating reply.","d8e7 e8e7 d7d5 g7g6 f6h5 f6d5"],
  ["wm1","win.material","4k3/8/1r6/8/8/4B3/8/4K3 w - - 0 1","Win a loose rook now.","Trace the bishop’s diagonals.","The bishop takes the undefended rook.","e3b6"],
  ["wm2","win.material","6k1/8/8/4n3/8/5Q2/8/6K1 b - - 0 1","Capture the undefended queen.","Trace all eight possible knight jumps.","The knight jumps to f3 to take the queen.","e5f3"],
  ["wm3","win.material","7k/8/4q3/8/8/8/4R3/6K1 w - - 0 1","Win the queen immediately.","Check open files first.","The queen is loose on the open e-file.","e2e6"],
  ["pp1","promote.pawn","8/2P4k/8/8/8/8/7K/8 w - - 0 1","Promote to the most powerful piece.","Advance to the last rank. Choose the piece that combines rook and bishop.","A queen can control ranks, files and diagonals.","c7c8q"],
  ["pp2","promote.pawn","8/2k5/8/8/8/7K/1p6/8 b - - 0 1","Make a new queen this turn.","Black’s pawns promote on rank one.","The pawn reaches b1 and promotes to a queen.","b2b1q"],
  ["pp3","promote.pawn","2r5/1P3k2/8/8/8/8/6K1/8 w - - 0 1","Capture and promote to a queen.","A pawn can capture diagonally on the last rank.","Taking the rook and promoting gains both material and a new queen.","b7c8q"],
  ["ip1","improve.piece","r1bqkbnr/pppp1pp1/2n4p/4p3/4P3/2P4P/PP1P1PP1/RNBQKBNR w KQkq - 0 4","Develop a knight and attack the e5 pawn.","Which knight can challenge the center on its first move?","Nf3 brings a new piece into play and attacks e5.","g1f3"],
  ["ip2","improve.piece","rnbqkbnr/1ppp1pp1/p6p/4p3/4P3/2P2N1P/PP1P1PP1/RNBQKB1R b KQkq - 0 4","Develop a knight that protects e5.","Check which center squares each knight would control.","Nc6 develops the queenside knight while adding a defender to e5.","b8c6"],
  ["ip3","improve.piece","rnbqkbnr/1pp1pp1p/p5p1/3p4/3P4/2P4P/PP2PPP1/RNBQKBNR w KQkq - 0 4","Develop a knight to defend d4.","Which knight can defend the pawn from its new square?","Nf3 protects the d4 pawn while clearing a path for castling.","g1f3"],
  ["kf1","knight.fork","1r3k2/8/8/2N5/8/8/8/6K1 w - - 0 1","Fork the king and rook.","Find a knight square that attacks both targets.","Nd7+ checks the king and attacks the rook on b8.","c5d7"],
  ["kf2","knight.fork","6k1/8/8/8/4n3/8/8/3K3R b - - 0 1","Check the king while attacking the rook.","Work backward from the two targets on the first rank.","The king must answer the check, leaving the rook under attack.","e4f2"],
  ["kf3","knight.fork","3q3k/8/8/4N3/8/8/8/1K6 w - - 0 1","Check the king and attack the queen.","Look for the square shared by both knight attacks.","The check wins time to take the queen.","e5f7"]
].map(([family,skill,fen,prompt,hint,why,moves])=>({family,skill,fen,prompt,hint,why,answers:moves.split(' ')}));

export const titles={
  'finish.mate':'Deliver checkmate','defend.mate':'Stop a mating threat','knight.fork':'Find a knight fork',
  'win.material':'Spot a capture','promote.pawn':'Promote a pawn','improve.piece':'Improve a piece'
};
export function signature(fen){
  return fen.split(' ').slice(0,4).join(' ');
}
export function seenIn(game){
  const seen=new Set(game.map(r=>signature(r.fen)));
  return catalog.filter(c=>seen.has(signature(c.fen))).map(c=>c.family);
}
export const label=(fen,u)=>new Chess(fen).move(u).san;
const mates=g=>g.moves({verbose:true}).filter(m=>m.san.endsWith('#'));
// The question determines what counts. Engine preference alone cannot prove uniqueness.
export function position(fen,played,best,loss=0,band=1){
  const game=new Chess(fen), options=game.moves({verbose:true});
  if(options.length<2)return null;
  const chosen=options.find(m=>m.lan===played||m.san===played);
  const recommended=options.find(m=>m.lan===best||m.san===best);
  if(!chosen||!recommended)return null;
  const after=new Chess(chosen.after), alternative=new Chess(recommended.after);
  const wins=options.filter(m=>m.san.endsWith('#')), danger=mates(after)[0];
  const missed=chosen.lan!==recommended.lan&&loss>=.65;
  const fork=(g,m)=>m.piece==='n'&&g.isCheck()&&g.board().flat().some(p=>
    p&&p.color===g.turn()&&'qr'.includes(p.type)&&g.attackers(p.square,m.color).includes(m.to));
  let prompt,hint,why,answers=[recommended.lan],skill='';
  if(wins.length){
    skill='finish.mate';
    answers=wins.map(m=>m.lan);
    prompt='Can you end the game in one move?';
    hint='Try every check. Could the king escape, block, or capture the attacker?';
    why=wins.length===1?'The king has no legal escape, block or capture.':'Each of these checks leaves the king without a legal reply.';
    if(wins.some(m=>m.lan==='h5f7')&&wins.some(m=>m.lan==='c4f7'))
      why='The bishop on c4 and queen on h5 both cover f7. Whichever one moves, the other protects it.';
  }else if(danger&&!mates(alternative).length){
    skill='defend.mate';
    answers=options.filter(m=>!mates(new Chess(m.after)).length).map(m=>m.lan);
    prompt='Which move prevents every immediate checkmate?';
    hint='Check the enemy’s threats. Can you block a line, defend the target or create an escape?';
    why=chosen.san+' allows '+danger.san+'. The accepted defenses stop immediate mate. They can differ in strength.';
  }else if(missed&&fork(alternative,recommended)){
    skill='knight.fork';
    answers=options.filter(m=>m.piece==='n'&&fork(new Chess(m.after),m)).map(m=>m.lan);
    prompt='Can a knight check the king and attack a rook or queen?';
    hint='Look for a square one knight jump from each target.';
    why='The king must answer the check. Check whether the other target can escape as part of that reply.';
  }else if(missed&&recommended.promotion){
    skill='promote.pawn';
    prompt='Which promotion did Crownforge choose?';
    hint='Compare checks and stalemate before you decide which piece to make.';
    why='Compare all four promotion choices. The engine preferred '+recommended.san+' in this search.';
  }else if(missed&&recommended.captured){
    skill='win.material';
    prompt='Which capture did Crownforge prefer here?';
    hint='List your captures and check what your opponent can take back.';
    why='Crownforge chose '+recommended.san+'. Compare the recapture before counting material.';
  }else{
    if(missed&&['n','b','r','q'].includes(recommended.piece)&&!alternative.isCheck())skill='improve.piece';
    prompt=missed?'Which move did Crownforge prefer?':'Can you reconstruct the engine’s first choice?';
    hint=band<2?'Look for threats against your pieces, then check what you can attack.':'Compare two candidates against the strongest reply you can find.';
    why='The engine preferred '+recommended.san+' here. Other moves can be playable too.';
  }
  return {skill,prompt,hint,why,fen,answers,played:chosen.san,chosen:chosen.lan,best:recommended.lan,
    positive:answers.includes(chosen.lan),equivalent:['finish.mate','defend.mate','knight.fork'].includes(skill)};
}
export function pick(rows,side,rating){
  const ordered=rows.map((r,i)=>({...r,ply:i+1})).filter(r=>r.side===side&&r.bestU)
    .sort((a,b)=>b.loss-a.loss||a.ply-b.ply);
  const band=rating>=2000?4:rating>=1600?3:rating>=1200?2:rating>=800?1:0;
  for(const row of ordered){
    const p=position(row.fen,row.played,row.bestU,row.loss,band);
    if(!p)continue;
    const cue=['Look for a check or an undefended piece.','Predict one reply before you move.',
      'Compare two candidate moves.','Calculate the strongest defense to each choice.',
      'Evaluate the position at the end of each line.'][band];
    return {...p,ply:row.ply,number:row.number,cue,reply:(Array.isArray(row.line)?row.line:(row.pv||'').split(' ')).slice(0,[1,2,3,4,6][band]).join(' ')};
  }
  return null;
}
export function due(checks,now=Date.now()){
  return checks.filter(q=>!q.outcome&&Date.parse(q.opens)<=now&&Date.parse(q.closes)>=now)
    .sort((a,b)=>Date.parse(a.closes)-Date.parse(b.closes))[0];
}
