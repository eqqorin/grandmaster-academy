// These original compositions are reserved for the five final Climb tests.
// Each key is unique and quiet. The line shows one maximal defense. The
// release test searches every defense and verifies the key at each decision.
// The Climb stage is curricular placement, not an empirical puzzle rating.
export const finals264=[
 ["king-route","2k5/5p2/3K4/4p1R1/8/2N5/8/8 w - - 0 1","d6c6 c8d8 c3d5 d8e8 g5g8",
  "Kc6 closes the escape route. Nd5 prepares the rook’s finish."],
 ["rook-switch","6r1/8/8/6r1/8/2k2B2/2P5/1K6 b - - 0 1","g5a5 f3e2 g8g1 e2d1 g1d1",
  "Ra5 cuts off the a-file. The other rook can now use the first rank."],
 ["knight-return","5K1k/5Bp1/6p1/5N2/4B3/8/8/8 w - - 0 1","f5d6 h8h7 f7g6 h7h6 d6f7",
  "Nd6 prepares Nf7. The bishop on f7 must clear the landing square with check."],
 ["interposition","8/8/6r1/8/4Pn1k/8/5b2/3R3K b - - 0 1","g6g3 d1d3 g3d3 e4e5 d3h3",
  "Rg3 prepares a rook check along the h-file. Exchanging the blocking rook keeps that threat."],
 ["countercheck","5k2/8/8/2pNK3/8/3Q4/3nB3/8 w - - 0 1","d3h7 d2f3 e5f6 f3e5 h7h8",
  "Qh7 allows a countercheck. Kf6 both escapes it and covers the king’s flight squares."]
];

export const finalKey264=index=>"climb264-"+finals264[index][0];
const keys=new Set(finals264.map((_,index)=>finalKey264(index)));

// Persist exposure on opening, even if a student exits before moving.
// An existing first result is immutable. A clean replay still earns the
// normal lesson credit, independently of the first-look measurement.
export function openFinal264(state,key){
 if(!keys.has(key))return null;
 if(state.tries[key]||state.wins[key])return false;
 state.tries[key]={theme:"calculation",total:0,clean:0,errors:0,firstLook:"opened"};
 return true;
}
export function markFinal264(state,key,fresh,correct){
 const r=state.tries[key];
 if(!keys.has(key)||!fresh||r?.firstLook!=="opened")return;
 r.firstLook=correct?"solved":"missed";
}

// For a one-move prevention study, the legal objective is the absence of
// a mating reply. Longer defensive exercises use the source continuation.
export const drillCues264={
 preventMate:"Stop the immediate mate. Choose the strongest defense and follow through.",
 knightFork:"Find a knight move attacking two valuable targets.",
 promotion:"Choose a promotion and calculate the reply.",
 capture:"Find the strongest capture. Test the opponent’s response.",
 forcingCheck:"Start with a check. Calculate the defense and finish the line.",
 endgame:"Compare king activity, pawn moves and forcing continuations.",
 quietMove:"Improve the position without checking or capturing on the first move.",
 pieceSafety:"Which attacked piece can move to a safe square?",
 openingTactic:"Find the tactical opportunity in the opening."
};
