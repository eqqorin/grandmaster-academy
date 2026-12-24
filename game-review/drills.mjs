import { Chess } from '../assets/chess.mjs';

// Public examples only. Never give a logged-in learner credit for a demo.
export const drills = {
  attack: {
    position: 'e4 c5 Bc4 Nc6 Qh5 Nf6',
    caption: '1.e4 c5 2.Bc4 Nc6 3.Qh5 Nf6',
    question: 'Your queen is under attack. Can you give checkmate in one?',
    hint: 'Look where your bishop and queen both attack. One can capture, the other can protect it.',
    lesson: 'Both Qxf7# and Bxf7# work. The piece that stays behind protects f7, so the king cannot capture the attacker.',
    next: 'defend', label: 'Find mate'
  },
  defend: {
    position: 'e4 e5 Qh5 Nc6 Bc4',
    caption: '1.e4 e5 2.Qh5 Nc6 3.Bc4',
    question: 'Stop every immediate checkmate. You only need to survive the next move.',
    hint: 'Interrupt the queen’s diagonal or add a defender to f7. Look for a reply after your move.',
    lesson: 'The mating threat is gone for this move. Two practical options are 3…g6, blocking the diagonal, and 3…Qe7, defending f7.',
    next: 'skewer', label: 'Defend'
  },
  skewer: {
    position: '3r4/8/8/3k4/8/8/8/R6K w - - 0 1',
    caption: 'White Kh1, Ra1 · Black Kd5, Rd8',
    question: 'Give a rook check that wins the other rook on your next move.',
    hint: 'Put the king and the rook on the same line. A king cannot ignore check.',
    lesson: 'The king must leave the d-file. It cannot move far enough to guard d8. After any legal reply, Rxd8 wins the rook.',
    next: 'loose', label: 'Skewer'
  },
  loose: {
    position: '3r4/8/8/4k3/8/8/8/3R3K w - - 0 1',
    caption: 'White Kh1, Rd1 · Black Ke5, Rd8',
    question: 'Can you win the loose rook immediately?',
    hint: 'Trace the d-file. Which squares on the way to the rook are occupied?',
    lesson: 'The file was clear and the king was too far away to recapture. Here you needed no preparatory check.',
    next: 'attack', label: 'Loose piece'
  },
  compare: {
    position: 'r7/5pkp/3q2p1/3Q4/8/8/5PPP/3R2K1 w - - 0 1',
    caption: 'White Kg1, Qd5, Rd1, f2, g2, h2 · Black Kg7, Qd6, Ra8, f7, g6, h7',
    question: 'Compare Qxa8 and Qxd6. Which wins material and keeps your king safe?',
    hint: 'The rook on d1 is a back-rank defender. Which move leaves it exposed?',
    lesson: 'Qxd6 removes the threat and wins the queen. After Qxa8? Black has Qxd1#. The white pawns leave the king no exit.',
    label: 'Candidates'
  }
};

export function position(id) {
  const line = drills[id].position;
  if (line.includes('/')) return new Chess(line);
  const game = new Chess();
  for (const move of line.split(' ')) game.move(move);
  return game;
}

export function examine(id, move) {
  const game = position(id);
  const played = game.move(move);
  let success = false, feedback = '';
  const mate = game.moves().find(m => m.endsWith('#'));
  switch (id) {
    case 'attack':
      success = game.isCheckmate();
      feedback = played.san === 'Qe2'
        ? 'That saves the queen. Look for a check that leaves the king no escape.'
        : game.isCheck() ? 'That checks the king, but Black can play ' + game.moves()[0] + '. Try another check.' : 'That leaves Black a move. Look for a check.';
      break;
    case 'defend':
      success = !mate;
      feedback = 'White can still play ' + mate + '. Block the threat or add a defender.';
      break;
    case 'skewer':
      success = game.isCheck() && game.moves().length > 0 && game.moves().every(reply => {
        game.move(reply);
        const wins = game.moves({verbose:true}).some(m => m.captured === 'r' && m.to === 'd8');
        game.undo();
        return wins;
      });
      feedback = game.isCheck() ? 'That checks the king. Can you line it up with the rook too?' : 'Give check first so Black cannot save the rook.';
      break;
    case 'loose':
      success = played.captured === 'r';
      feedback = 'The rook could escape. Choose a capture on this turn.';
      break;
    case 'compare':
      success = played.san === 'Qxd6';
      feedback = mate ? 'Black has ' + mate + '. Which capture removes the attacker?' : 'Test either Qxa8 or Qxd6. Calculate one reply before choosing.';
      break;
  }
  return {game, played, success, feedback: success ? drills[id].lesson : feedback};
}
