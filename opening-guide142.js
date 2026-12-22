// Original Academy teaching lines. Each setup is followed by the decisions
// in one model continuation. Good alternatives are possible in an opening.
export const openings=[
  ['Italian Game', 'Use the c4 bishop to press f7. Decide whether to open the center or support it first.',
    'Build the Italian center', 'Counter in the Two Knights',[
    ['e4 e5 Nf3 Nc6','Bc4 Bc5 d3','Develop toward f7, then anchor e4 with a pawn.','The bishop bears on f7 and d3 protects e4. That lets the other pieces come out without forcing the center open.'],
    ['e4 e5 Nf3 Nc6 Bc4 Nf6','d3 Bc5 O-O','Reinforce e4 and use the short route to king safety.','The d-pawn protects e4 from the f6 knight. Castling puts the h1 rook one step from the e-file.'],
    ['e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 O-O d6','c3 O-O Re1','Make room for the bishop on c2, then station the rook behind e4.','With c2 clear the bishop can retreat through b3. The e1 rook helps support the eventual d4 break.'],
    ['e4 e5 Nf3 Nc6 Bc4 Bc5','c3 Nf6 d4','Support a central break with your c-pawn. Then put the question to the bishop on c5.','The d4 push attacks both the bishop and e5. The c3 pawn can recapture on d4.'],
    ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4','cxd4 Bb4+ Bd2','Restore the pawn center. Meet the check by offering a bishop trade.','The c-pawn forms a d4–e4 duo. The dark bishop can block on d2 because the d-pawn has moved.'],
    ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5','d5 exd5 Na5','Cut the attack on f7, then chase the bishop with the c6 knight.','The d-pawn interrupts the diagonal to f7. The knight then gains time by attacking the bishop on c4.'],
    ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+','c6 dxc6 bxc6','Intercept the check with the c-pawn. Recapture to hit the bishop.','The b-pawn lands on c6 with tempo. Black gets open lines and rapid development for the pawn.']
  ]],
  ['Ruy Lopez','Attack the defender of e5. Time the bishop retreat and build a center without losing e4.',
    'Keep the Spanish bishop','Develop against the Spanish',[
    ['e4 e5 Nf3 Nc6 Bb5','a6 Ba4 Nf6','Question the bishop with a wing pawn and develop against e4.','The a6 pawn prepares a future b5. The knight on f6 immediately attacks White’s e-pawn.'],
    ['e4 e5 Nf3 Nc6 Bb5 Nf6','O-O Nxe4 d4','Castle, then challenge the e5 pawn after the Berlin capture.','The central break opens lines while the black king is still on e8. White can recover material by active play.'],
    ['e4 e5 Nf3 Nc6 Bb5 a6 Bxc6','dxc6 O-O f6','Recapture with the d-pawn. Use a flank pawn to hold e5.','Opening the d-file frees the c8 bishop. The f6 pawn supports e5, although Black must watch the exposed diagonal to the king.'],
    ['e4 e5 Nf3 Nc6 Bb5 a6','Ba4 Nf6 O-O','Keep pressure on c6. Castle once the knight attacks e4.','The bishop retains its pressure from a4. Castling makes the rook available for the e-file.'],
    ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7','Re1 b5 Bb3','Protect e4 with a rook, then retreat to the diagonal toward f7.','The rook frees the queen’s knight to choose its route. From b3 the bishop points toward Black’s kingside.'],
    ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O','Be7 Re1 b5','Choose the closed defense. Develop the king bishop, then push the bishop back.','Be7 prepares castling. The b-pawn gains space while sending the bishop away from the knight on c6.'],
    ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3','d6 c3 O-O','Secure the central pawn with its neighbor and castle.','The d6 pawn protects e5. The king is safe before White can strike with d4.']
  ]],
  ['Open Sicilian','Exchange a wing pawn for a center pawn. Compare queenside expansion and the long diagonal.',
    'Open the d-file','Choose a Sicilian setup',[
    ['e4 c5 Nf3 d6','d4 cxd4 Nxd4','Offer the d-pawn and recapture with the developed knight.','White gets an active knight on d4. Black has a half-open c-file and an extra central pawn.'],
    ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6','Nc3 a6 Be3','Defend e4 with a new piece. Develop the bishop to support d4.','The c3 knight protects e4. Be3 reinforces the knight and leaves open the option of queenside castling.'],
    ['e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3','e5 Ndb5 d6','Hit the centralized knight with the e-pawn. Prevent it from invading d6.','The Sveshnikov gains time and space. Black accepts a hole on d5 and must play actively.'],
    ['e4 c5 Nf3 Nc6','d4 cxd4 Nxd4','Enter an open position against the knight on c6. Retake with a knight.','White trades the d-pawn for Black’s c-pawn and activates the f3 knight. Notice both sides can now use the d4 square.'],
    ['e4 c5 Nf3 e6','d4 cxd4 Nxd4','Challenge c5 with the d-pawn against the e6 setup. Recapture with a piece.','The knight returns to the center. The e6 pawn covers d5 and keeps several Sicilian structures available.'],
    ['e4 c5 Nf3 d6 d4 cxd4 Nxd4','Nf6 Nc3 a6','Attack e4 with a knight. Choose the Najdorf move that controls b5.','The knight develops with a threat. The a6 pawn restrains the white pieces and prepares expansion with b5.'],
    ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3','Bg7 f3 O-O','Complete the Dragon fianchetto and secure the king.','From g7 the bishop looks down the long diagonal through f6. Castling makes the f8 rook available for central play.']
  ]],
  ['French Defense','Identify the base of the pawn chain. Use pressure on d4 or e5 to undermine White’s space.',
    'Support the advance','Attack the pawn chain',[
    ['e4 e6 d4 d5','e5 c5 c3','Take space and support the base on d4 with a pawn.','White’s e5 pawn restricts the king knight. The c3 pawn supports d4 when Black attacks the base of the chain.'],
    ['e4 e6 d4 d5 Nc3','Bb4 e5 c5','Pin the c3 knight, then undermine d4.','The Winawer bishop attacks a knight that cannot move without exposing its king. The c-pawn strikes at the center.'],
    ['e4 e6 d4 d5 Nd2','c5 exd5 exd5','Challenge d4 directly. Recapture with the pawn from e6.','The Tarrasch setup avoids a pin on c3. Recapturing from e6 opens a diagonal for Black’s light bishop.'],
    ['e4 e6 d4 d5 e5 c5','c3 Nc6 Nf3','Guard d4 twice. Add a pawn first, then a knight.','The c3 pawn and f3 knight both defend d4. White needs that support before attacking on the kingside.'],
    ['e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6','a3 Nh6 b4','Prepare a queenside pawn thrust that attacks c5.','The pawn on a3 supports b4. White gains space and asks Black to resolve the pressure on d4.'],
    ['e4 e6 d4 d5 e5','c5 c3 Nc6','Strike at d4 with the c-pawn and add a knight attack.','The knight and pawn attack d4. Removing that support would leave e5 more exposed.'],
    ['e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3','Qb6 a3 Nh6','Bring the queen against b2 and d4. Start the knight’s route to f5.','The pressure on b2 ties down the c1 bishop. A knight on f5 would add another attack on d4.']
  ]],
  ['Queen’s Gambit','Use the c-pawn to challenge d5. Study when to pin a knight, exchange in the center or recover a pawn.',
    'Develop with pressure','Hold the center as Black',[
    ['d4 d5','c4 e6 Nc3','Challenge d5 with a wing pawn. Add a knight attack to d5.','White attacks d5 twice and can prepare e4. Black’s solid pawn chain limits the c8 bishop.'],
    ['d4 d5 c4 dxc4','Nf3 Nf6 e3','Control e5 and unblock the bishop that can recover c4.','The knight slows Black’s e5 break. The e3 pawn clears the route from f1 to c4.'],
    ['d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4','a4 Bf5 e3','Discourage b5, then open the diagonal to c4.','White prevents the easy reinforcement of the c4 pawn. The bishop on f1 can recapture.'],
    ['d4 d5 c4 e6 Nc3 Nf6','Bg5 Be7 e3','Pin the knight to the queen. Support the center once your bishop is outside the pawn chain.','The g5 bishop creates pressure before e3 closes its original diagonal. The bishop on f1 can now develop.'],
    ['d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5','Bg5 Be7 e3','In the Exchange structure, activate the c1 bishop before playing e3.','After the exchange White has two queenside pawns against three. The bishop is free and a future b4–b5 can attack Black’s pawn structure.'],
    ['d4 d5 c4 e6 Nc3','Nf6 Bg5 Be7','Defend d5 with a knight. Break the relative pin on that knight.','Be7 interposes the bishop between g5 and d8 and clears the way to castle.'],
    ['d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3','O-O Nf3 Nbd7','Castle and develop the b8 knight to reinforce f6.','The d7 knight supports f6 and can help the central break with c5. Black can finish development before opening the position.']
  ]],
  ['King’s Indian Defense','See how Black challenges a large pawn center with a fianchetto and a well-timed pawn break.',
    'Claim space as White','Challenge space as Black',[
    ['d4 Nf6 c4 g6 Nc3','Bg7 e4 d6','Develop on the long diagonal. Control e5 with the d-pawn.','The bishop will become powerful when the f6 knight moves. The d6 pawn restrains e5 and supports a future central break.'],
    ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6','Nf3 O-O Be2','Develop the king knight and the king bishop for short castling.','The knight controls d4 and e5. The bishop move frees f1 for the rook once White castles.'],
    ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6','d5 Ne7 b4','Gain space with tempo against c6. Start the queenside pawn advance.','The closed center makes play on the wings important. White’s b-pawn helps prepare c5.'],
    ['d4 Nf6 c4 g6','Nc3 Bg7 e4','Develop the queen knight to back a two-square e-pawn advance.','The knight on c3 supports e4. White builds a broad center before deciding how to protect the king.'],
    ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O','Be3 e5 d5','Develop the dark bishop in the Sämisch setup, then close the center.','The f3 pawn supports e4 and the bishop on e3 eyes the queenside. Pushing d5 takes space while Black seeks counterplay.'],
    ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3','O-O Be2 e5','Secure the king, then use the e-pawn to challenge d4.','The e5 break attacks the base of White’s center. The d6 pawn supports the advance.'],
    ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O','Nc6 d5 Ne7','Increase pressure on d4. When the pawn advances, retreat the knight toward the kingside.','The knight on e7 makes room for a future c-pawn advance. It can also support kingside play after the f6 knight moves.']
  ]]
];

