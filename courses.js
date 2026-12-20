// Each line starts on the student's turn. Replies are examples, not forced unless specified.
export const courses = [
  [
    "Beginner",
    "First steps",
    "White moves first. Files run a to h, ranks 1 to 8. Tap a piece and a marked destination. Pawns advance straight, capture diagonally and may advance two squares on their first move. Occupy e4, then capture the pawn that challenges you on d5.",
    null,
    "e4 d5 exd5",
  ],
  [
    "Beginner",
    "Develop with purpose",
    "Knights jump in an L. Attack e5 with the king knight. Bishops travel diagonally. Aim the light bishop at f7, the pawn protected only by the king. Castle short by moving the king two squares toward its rook. Neither may have moved and the king cannot cross check.",
    null,
    "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O",
  ],
  [
    "Beginner",
    "Meet a mating threat",
    "Play Black. A queen moves on ranks, files and diagonals. White threatens mate on f7 with queen and bishop. Here the queen on h5 attacks f7 along a diagonal. Block it with the knight from g8. Count the attackers before chasing the queen.",
    "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 4 3",
    "Nf6",
  ],
  [
    "Beginner",
    "Box in the king",
    "Checkmate means the king is attacked with no legal escape. Your king protects g7. Place the queen there. Avoid a quiet move that takes away every escape without check, which would be stalemate.",
    "7k/5K2/8/6Q1/8/8/8/8 w - - 0 1",
    "Qg7#",
  ],
  [
    "Beginner",
    "Rook and king",
    "Rooks move horizontally or vertically. Your king controls all three escape squares on rank seven. Deliver check along rank eight.",
    "4k3/8/4K3/8/8/8/8/R7 w - - 0 1",
    "Ra8#",
  ],
  [
    "Beginner",
    "Promote with check",
    "Pawns on the last rank become a queen, rook, bishop or knight. Promote to a queen here to give check along the rank.",
    "7k/P7/1K6/8/8/8/8/8 w - - 0 1",
    "a8=Q+",
  ],
  [
    "Intermediate",
    "Take the opposition",
    "Place your king on e5, two ranks from the other king. With one square between you, Black must yield ground. When the king steps left, outflank it to the right.",
    "8/4k3/8/8/4K3/4P3/8/8 w - - 0 1",
    "Ke5 Kd7 Kf6",
  ],
  [
    "Intermediate",
    "Légal’s trap",
    "Black has pinned the knight to your queen. Test the apparent pin by taking e5. If Black grabs the queen, check on f7 and bring the second knight to d5 for mate. Black could instead decline the bait by taking the knight on e5.",
    "r2qkbnr/ppp2ppp/2np4/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 5",
    "Nxe5 Bxd1 Bxf7+ Ke7 Nd5#",
  ],
  [
    "Intermediate",
    "Create counterplay",
    "As Black in the Sicilian, trade the flank pawn for White’s central d-pawn. Develop with tempo against e4, then prepare a queenside expansion with a6.",
    "rnbqkbnr/pp2pppp/3p4/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3",
    "cxd4 Nxd4 Nf6 Nc3 a6",
  ],
  [
    "Advanced",
    "Cut off the king",
    "Your passer needs two tempi. Find a forcing rook move that keeps the black king away and then race to promotion.",
    "6k1/8/P7/1K6/8/8/7r/R7 w - - 0 1",
    "Rg1+ Kh8 a7 Kh7 a8=Q",
  ],
  [
    "Advanced",
    "Avoid stalemate",
    "Promote and force mate on your next turn. Before you choose a piece, count how many legal replies the defender would have.",
    "8/k1P5/2K5/8/8/8/8/8 w - - 0 1",
    "c8=R Ka6 Ra8#",
  ],
  [
    "Advanced",
    "Calculate a forcing finish",
    "The king has a single escape route. Calculate how to close it with a black piece and deliver mate in two.",
    "5r1k/6pp/7N/3Q4/8/8/8/K7 w - - 0 1",
    "Qg8+ Rxg8 Nf7#",
  ],
];
courses.push(
  [
    "Beginner",
    "Escape check",
    "A king moves one square and cannot enter check. When attacked, capture the attacker, block the attack or move the king. Here capture the undefended rook with your king.",
    "7k/8/8/8/8/8/4r3/4K3 w - - 0 1",
    "Kxe2",
  ],
  [
    "Beginner",
    "En passant",
    "A pawn that moves two squares can be captured as if it had moved one. The capture must be immediate. Black has just played d7 to d5. Capture on d6 with the e-pawn.",
    "7k/8/8/3pP3/8/8/8/K7 w - d6 0 2",
    "exd6",
  ],
  [
    "Intermediate",
    "A pawn race",
    "Count moves before chasing a distant pawn. Both sides can promote in two moves, but the white queen arrives with check. Push the b-pawn all the way.",
    "7k/8/1P6/8/8/6p1/8/K7 w - - 0 1",
    "b7 g2 b8=Q+",
  ],
  [
    "Intermediate",
    "The square of the pawn",
    "Can the black king catch the runner? Move diagonally toward the promotion square, keeping pace with the pawn. Finish by capturing the pawn before it promotes.",
    "8/8/8/4k3/P7/8/8/7K b - - 0 1",
    "Kd5 a5 Kc6 a6 Kb6 a7 Kxa7",
  ],
  [
    "Advanced",
    "Philidor defense",
    "Defend the draw as Black. Deny the king entry until the pawn moves, then find a checking distance that leaves the king nowhere to hide.",
    "4k3/8/r7/4PK2/8/8/7R/8 b - - 0 1",
    "Rb6 e6 Rb1 Kf6 Rf1+",
  ],
  [
    "Advanced",
    "Break a blockade",
    "Three pawns face three. Calculate both captures before your first push, then break through without king support.",
    "7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1",
    "b6 axb6 c6 bxc6 a6",
  ],
);
const tiers = ["Beginner", "Intermediate", "Advanced"];
courses.sort((a, b) => tiers.indexOf(a[0]) - tiers.indexOf(b[0]));

// Keep the v82 course indices above stable. New lessons append to the saved unit IDs.
// Tactical positions below use the bundled Lichess CC0 collection. Commentary is Academy teaching material.
courses.push(
  ["Beginner","Two rooks · The ladder","The rook on a5 guards the fifth rank. Check on the sixth with the other rook. Alternate rooks to drive the king toward the edge.","8/8/4k3/R7/8/8/8/1R5K w - - 0 1","Rb6+ Ke7 Ra7+ Ke8 Rb8#",{"coaching":["Now use the a-rook to check on the seventh rank.","Finish the ladder with the b-rook."],"explanation":"One rook seals the escape rank while the other gives check. On the last move the king runs out of board."}],
  ["Beginner","Rook and queen","The rook guards every square on the seventh rank. Move the queen next to the king on a square the rook protects.","6k1/R7/5Q2/8/8/8/8/K7 w - - 0 1","Qg7#",{"explanation":"The rook protects g7. The queen attacks the king and covers f8, h8, f7 and h7."}],
  ["Beginner","Knight · Smothered mate","Black’s own rook and pawns fill the escape squares. Jump over them to give a knight check.","6rk/6pp/7N/8/8/8/8/K7 w - - 0 1","Nf7#",{"explanation":"A knight check cannot be blocked. The rook on g8 and pawns on g7 and h7 box in the king."}],
  ["Beginner","Rook and knight","The knight on e7 watches g8 and g6. A pawn blocks g7. Slide your rook onto the open h-file.","8/4N1pk/8/8/8/8/2K5/R7 w - - 0 1","Rh1#",{"explanation":"This is Anastasia’s mate. The knight covers the two exits beside the pawn while the rook checks along the edge."}],
  ["Beginner","Two knights · A helping pawn","The e7 knight covers g8 and your king covers g7. Black’s pawn blocks h7. Give check with the other knight.","7k/4N2p/3N1K2/8/8/8/8/8 w - - 0 1","Nf7#",{"explanation":"The pawn takes away a flight square. Two knights can deliver mate in some positions but cannot force it against a lone king."}],
  ["Beginner","Bishop and knight","Your king guards g7 and g8. The knight covers h7. Find a diagonal check with the bishop.","5N1k/2B2K2/p7/8/8/8/8/8 w - - 0 1","Be5#",{"explanation":"The bishop attacks h8 on its own color. The knight and king cover the other three squares. This is the final mating pattern."}],
  ["Intermediate","Seal the corner","Find mate in two. Start with a knight check that sends the king toward the corner.","r4rk1/pbpp2p1/1p4Qp/3Nn3/3q1N2/3B4/PP3PPP/5RK1 w - - 6 21","Ne7+ Kh8 Qh7#",{"id":"00tgU","rating":1524,"explanation":"The knight drives the king to h8. The bishop on d3 protects the queen’s landing square on h7."}],
  ["Intermediate","Decoy on the back rank","Play Black. Lure the king onto a rank where your second rook can deliver mate in two.","1n3r1k/p5pp/8/7Q/4P3/2NPB3/PPP3qP/R2KRr2 b - - 4 21","Rxe1+ Kxe1 Rf1#",{"id":"01CQ7","rating":1520,"explanation":"The first rook captures on e1 to draw the king out. The second uses the open f-file and the queen protects f1."}],
  ["Intermediate","Deflect the blocker","White can force mate in three. Work out how to clear the eighth rank and bring both rooks into play.","6rk/3Q2bp/p2p4/5p2/Pq6/2p4P/2P5/K3R1R1 w - - 9 35","Qxg7+ Rxg7 Re8+ Rg8 Rgxg8#",{"id":"01aP5","rating":1453,"explanation":"The queen draws the rook off g8. White checks along the eighth rank, then removes the last blocker."}],
  ["Intermediate","A moving cage","Play Black and mate in three. After each check, count the white king’s remaining exits.","8/8/4P1kp/2R2Np1/2P5/1P4K1/r7/4n3 b - - 0 35","Rg2+ Kh3 g4+ Kh4 Nf3#",{"id":"01riG","rating":1494,"explanation":"The rook shifts the king to h3. The pawn chases it onto h4 and the knight finishes from f3."}],
  ["Intermediate","Fork the king and knight","Give up one attacker to bring a target onto the same diagonal or rank as a queen check.","r2qk2r/pp2ppbp/1n1p2p1/3P4/2n5/2NBBP1P/PP3P2/R2QK2R w KQkq - 0 13","Bxc4 Nxc4 Qa4+ Qd7 Qxc4",{"id":"0017R","rating":1652,"explanation":"After the bishop exchange the knight lands on c4. The queen checks on a4 and recovers the knight after Black blocks."}],
  ["Intermediate","Skewer through a check","Find two forcing checks as Black. Look past the king for an undefended rook.","7k/2p3p1/5p1p/2Qq4/3Pr3/4P3/P4P1P/1R4K1 b - - 3 26","Rg4+ Kf1 Qh1+ Ke2 Qxb1",{"id":"00h95","rating":1696,"explanation":"After the rook check, the queen checks from h1. The king moves off the first rank, exposing the rook on b1."}],
  ["Intermediate","Clear the diagonal","White can lure the queen onto the long diagonal. Find a way to open the line with tempo.","2r2rk1/pbq1bppp/8/8/2p1N3/P1Bn2P1/2Q2PBP/1R3RK1 w - - 4 24","Rxb7 Qxb7 Nf6+ Bxf6 Bxb7",{"id":"001XA","rating":1774,"explanation":"The rook draws the queen to b7. A knight check opens the g2 bishop’s diagonal and leaves the queen exposed."}],
  ["Advanced","Four checks to mate","White to move. Force checkmate in four. Include the possibility of giving check and receiving a check in return.","r7/1pq1rp1R/6p1/pp1p3R/P2Pn1k1/3QP3/4KPP1/8 w - - 0 29","Qxe4+ dxe4 f3+ exf3+ gxf3+ Kg3 Rg5#",{"id":"0BebU","rating":2845,"explanation":"The queen draws a pawn to e4. The f-pawn check provokes a countercheck, and the g-pawn recapture opens the g-file for the rook."}],
  ["Advanced","The poisoned rook","Force the queen onto a square vulnerable to a knight fork. Calculate the entire exchange before moving.","2n2k1r/1p1q1pbp/p2pp1p1/4P1N1/3P4/4P3/P3R1PP/5QK1 w - - 3 26","Rc2 Nb6 Rc7 Qxc7 Nxe6+ Kg8 Nxc7",{"id":"0I6iW","rating":2840,"explanation":"The rook draws the queen to c7. The knight captures on e6 with check, then takes the queen."}],
  ["Advanced","Let the pawn promote","White must stop the h-pawn without losing the threat of promotion. Calculate through the opponent’s promotion.","4k3/8/5KP1/8/8/1R5p/5r2/8 w - - 5 57","Kg7 h2 Re3+ Kd7 Rh3 Rg2 Kf7 h1=Q Rxh1",{"id":"0HwEu","rating":2897,"explanation":"The rook checks from e3 and swings across to h3. The king move frees the g-pawn, and the rook takes the new queen."}],
  ["Advanced","The last tempo","White’s b-pawn faces a rook. Find the piece that can buy just enough time for promotion.","4k3/1K3p2/4pPp1/1P2N2p/5P2/8/7P/1r6 w - - 11 47","b6 Rh1 Kc6 Rxh2 Nc4 Rc2 b7 Rxc4+ Kb5 Kd7 b8=Q",{"id":"02gol","rating":2753,"explanation":"The knight goes to c4 and draws the rook there with check. The king moves to b5 and the pawn queens."}],
  ["Advanced","Stop two passers","White to move. Calculate the promotion race all the way to the square that stops both black pawns.","8/8/8/1pp1K3/1k3P2/8/8/8 w - - 0 56","f5 c4 f6 c3 f7 c2 f8=Q+ Kb3 Qf4 b4 Qc1",{"id":"0Do26","rating":2858,"explanation":"Promotion with check buys a tempo. The queen uses f4 to reach c1, blocking the c-pawn before the b-pawn can support it."}],
  ["Advanced","Break through on two wings","Create a passed pawn while keeping Black’s king away. Calculate seven of your moves before starting.","8/8/4p3/3pP1pp/8/2K4P/5PP1/3k4 w - - 2 46","h4 g4 Kd3 Ke1 f4 g3 f5 exf5 e6 Kf2 e7 Kxg2 e8=Q",{"id":"0PmcD","rating":2807,"explanation":"The h-pawn fixes the structure. The f-pawn draws the e-pawn away so the white e-pawn can run."}],
  ["Advanced","Clear the first rank","A bishop can take your rook. Decide whether to save it or press the attack, then calculate through the exchanges.","3r1b2/p4kpQ/q7/Ppp2P2/2p5/2Pp2P1/6bP/R4RK1 w - - 0 25","f6 Bxf1 fxg7 Bxg7 Rxf1+ Qf6 Rxf6+ Kxf6 Qh4+ Ke6 Qxd8",{"id":"08lNe","rating":2723,"explanation":"The pawn on f6 draws the bishop away. White recaptures on f1 with check and the final queen check exposes the rook on d8."}],
  ["Advanced","The quiet first move","Find a quiet move for White that coordinates three attackers. Follow the forcing line through two rook captures.","4rr2/p4p1k/1p3Pp1/2p1P3/3q3b/4Q3/6RK/1B2R3 w - - 1 39","Qf3 Rxe5 Bxg6+ Kh6 Re4 fxg6 Rxd4 cxd4 Qf4+ Bg5 Qxe5",{"id":"0KMgT","rating":2957,"explanation":"The queen steps to f3. The bishop check and rook maneuvers remove Black’s queen, then a final check wins the rook on e5."}],
  ["Advanced","Final test · The open file","Black has a dangerous attack and a threatened king. Find the sequence that breaks into the first rank and wins the queen.","r4b2/2q2k2/2p2pR1/3p1P1p/3pn2P/Pp6/1P2Q1B1/1NK3R1 b - - 1 31","Qf4+ Nd2 d3 Qxd3 Rxa3 Bxe4 Ra1+ Qb1 Rxb1+",{"id":"09KIV","rating":3049,"explanation":"The queen check forces a block. The pawn deflects White’s queen, the rook enters on a3 and a back-rank check forces the queen to interpose."}],
);

// Display order is independent of storage. Each number refers to an existing unit.
export const sections = [
  {tier:"Beginner", blurb:"See which squares each piece covers. Practice the finish one move at a time.",groups:[
    ["First moves",[0,1,2,6]],
    ["Checkmate with rooks and queens",[3,4,18,19]],
    ["Checkmate with knights and bishops",[20,21,22,23]],
    ["Special pawn moves",[5,7]],
  ]},
  {tier:"Intermediate", blurb:"Plan two or three moves ahead. Use checks to move defenders out of the way.",groups:[
    ["Opening traps and counterplay",[9,10]],
    ["Mate in two or three",[24,25,26,27]],
    ["Forcing tactics",[28,29,30]],
    ["Pawn endings",[8,11,12]],
  ]},
  {tier:"Advanced", blurb:"Calculate through sacrifices, counterchecks and promotion races. Some lines require seven moves from you.",groups:[
    ["Precision endings",[13,14,16,17]],
    ["Sacrifices and forcing lines",[15,31,32,37]],
    ["Deep endgame calculation",[33,34,35,36]],
    ["Final tests · 2900+ difficulty",[38,39]],
  ]},
];
const teachingIds=new Set(courses.map(row=>row[5]?.id).filter(Boolean));
export function examPositions(pool,tier) {
  const check={
    Beginner:(plies,r)=>plies===1 && r<=900,
    Intermediate:(plies,r)=>(plies===3||plies===5) && r>=1200 && r<=1750,
    Advanced:(plies,r)=>plies>=7 && r>=2450,
  }[tier];
  // Sample each theme in rounds so one common motif cannot dominate an exam.
  const groups=new Map();
  const rows=pool.filter(([id,,line,r])=>!teachingIds.has(id)&&check(line.length,r))
    .sort((a,b)=>a[3]-b[3]);
  for(const row of rows){
    if(!groups.has(row[4]))groups.set(row[4],[]);
    groups.get(row[4]).push(row);
  }
  const quotas=new Map([...groups.values()].map(group=>[group,0]));
  for(let remaining=Math.min(30,rows.length);remaining>0;){
    for(const [group,count] of quotas){
      if(remaining && count<group.length){
        quotas.set(group,count+1);
        remaining--;
      }
    }
  }
  // Spread the selections across the rating range within each theme.
  return [...quotas].flatMap(([group,count])=>Array.from({length:count},(_,i)=>
    group[Math.round(i*(group.length-1)/Math.max(1,count-1))]
  )).sort((a,b)=>a[3]-b[3]);
}
