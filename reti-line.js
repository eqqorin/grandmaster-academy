import { Chess } from './assets/chess.mjs';

// An illustrative exchange sequence, not a forced variation or engine evaluation.
export const line = 'Nf3 d5 c4 e6 g3 Nf6 Bg2 Be7 O-O O-O b3 c5 Bb2 Nc6 e3 b6 Nc3 Bb7 cxd5 exd5 d4 cxd4 Nxd4 Nxd4 Qxd4 Bc5 Qh4 Ne4 Qxd8 Raxd8 Nxe4 dxe4 Rfd1 f5 Bd4 Bxd4 Rxd4 Rxd4 exd4 Rd8 Rd1 Bd5 Bf1 Rc8 Bc4 Bxc4 bxc4 Rxc4 d5 Kf7 d6 Ke8 d7+ Kd8 Rd5'.split(' ');
const lessons = [
  'Develop the knight toward the center. On f3 it controls d4 and e5.',
  'Claim space with the d-pawn while White has no central pawns out.',
  'Attack the d5 pawn from the side. This is the defining Réti challenge.',
  'Support d5 with a pawn and clear the diagonal for your dark-square bishop.',
  'Make room on g2 for the bishop. It will look toward d5 once the knight moves.',
  'Develop a knight and add another defender to d5.',
  'Put the bishop on the long diagonal and prepare to castle.',
  'Clear the last square between king and rook so you can castle.',
  'Castle before opening the center.',
  'Get the king to safety before challenging c4.',
  'Prepare to develop the second bishop to b2.',
  'Challenge d4 with the c-pawn. Keep your central pawns supported.',
  'Aim the second bishop at the knight on f6.',
  'Develop the queenside knight and increase control of d4.',
  'Prepare d4 by protecting that square with the e-pawn.',
  'Make room for the bishop on b7 and support c5.',
  'Attack d5 again with the queenside knight.',
  'Place the bishop behind the knight on the long diagonal.',
  'Exchange on d5 to change the pawn structure before playing d4.',
  'Recapture with the e-pawn to keep two pawns side by side.',
  'Challenge c5 now that your king is safe and both bishops are active.',
  'Exchange on d4. Watch what happens to your d5 pawn when c5 clears.',
  'Recapture with the f3 knight to uncover the bishop on g2.',
  'Trade the c6 knight for the knight on d4.',
  'Recapture with the queen and keep the e3 pawn in place.',
  'Develop the bishop to c5 with an attack on the queen.',
  'Move the queen out of danger and keep an eye on f6.',
  'Move the knight to e4, opening the diagonal between the queens.',
  'Trade queens before dealing with the centralized knight.',
  'Recapture with the a-rook so the other rook stays near your king.',
  'Trade the c3 knight for the centralized knight.',
  'Recapture with the d-pawn. The bishop on b7 supports it.',
  'Contest the open d-file with the rook from f1.',
  'Support the advanced e4 pawn with the f-pawn.',
  'Block the d-file with the b2 bishop and challenge the bishop on c5.',
  'Exchange bishops on d4 to simplify.',
  'Recapture with the rook to keep pressure on the d-file.',
  'Trade one pair of rooks before contesting the file again.',
  'Recapture with the pawn. There are no black pawns ahead on the c, d or e files.',
  'Bring your last rook to the file in front of the passed pawn.',
  'Put your rook behind the passed pawn so it can advance.',
  'Block the passed pawn with the bishop.',
  'Reroute the bishop through f1 so it can challenge the blockade from c4.',
  'Take the open c-file and prepare to support the bishop.',
  'Challenge the blockading bishop. Calculate the pawn exchange first.',
  'Exchange on c4 where your rook can help recover the pawn.',
  'Recapture with the b-pawn to remove the blockade.',
  'Take the pawn with your rook. White now has a dangerous passed d-pawn.',
  'Advance the passed pawn while your rook supports it from behind.',
  'Bring the king toward the promotion square. Your rook can stay active on the fourth rank.',
  'Push again while the rook protects your pawn. Count how quickly the black king can reach d8.',
  'Approach d8. The white rook protects d6, so plan to block the pawn instead of capturing it.',
  'Push with check. A pawn on the seventh rank ties the enemy king to its defense.',
  'Block the pawn on its promotion square. Taking it would walk into the rook on d1.',
  'Activate your rook on the fifth rank. It still protects d7 and now attacks f5.'
];

export function startAt(ply) {
  const game = new Chess();
  for (const san of line.slice(0, ply)) game.move(san);
  return game;
}

export function lesson(game) {
  const history = game.history();
  const i = history.length;
  if (i >= line.length || !history.every((m,j) => line[j] === m)) return null;
  return { san: line[i], idea: lessons[i] };
}

export function phase(game) {
  const pieces = game.board().flat().filter(p => p && !'kp'.includes(p.type));
  if (pieces.length <= 4 && !pieces.some(p => p.type === 'q')) return 'Endgame';
  return game.moveNumber() < 10 ? 'Opening' : 'Middlegame';
}

export function result(game) {
  if (game.isCheckmate()) return (game.turn() === 'w' ? 'Black' : 'White') + ' wins by checkmate.';
  if (game.isStalemate()) return 'Draw by stalemate.';
  if (game.isInsufficientMaterial()) return 'Draw by insufficient material.';
  if (game.isThreefoldRepetition()) return 'Draw by repetition.';
  if (game.isDrawByFiftyMoves()) return 'Draw by the fifty-move rule.';
  return '';
}
