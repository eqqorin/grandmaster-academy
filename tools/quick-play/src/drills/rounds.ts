import type { Chess, Move, Square } from 'chess.js'
import { play } from '../rules.ts'

export type Rules = typeof Chess
export type Moment = { fen: string; played: string; bestU: string; refutation: string }
export type Step = { title: string; prompt: string; board: Chess; answer: Move; mate?: boolean }
export type Round = { steps: Step[]; lesson: string }
const names = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
export const piece = (m: Move) => names[m.piece]
export const color = (c: string) => (c === 'w' ? 'White' : 'Black')

// Each composition has one mate on A, one reply to that check on B, and a different mate on B.
// Black exercises reflect ranks and exchange colors to keep the geometry and pawn direction.
const compositions = [
  [
    '7k/8/5R2/1K6/6Q1/8/8/8',
    'g4d7',
    'w',
    'The queen changes which exit she covers. Use the rook to close the other one.',
  ],
  [
    '3k4/5Qn1/1K4B1/8/8/8/8/8',
    'g7e6',
    'b',
    'The knight guards a different checking square. Aim the queen at the square it left behind.',
  ],
  [
    '1k6/4R3/K7/6b1/8/2Q5/8/8',
    'g5h6',
    'w',
    'From h6 the bishop can block on f8. A rook check from e8 gives it no way to reach d8.',
  ],
  [
    '4QN1k/8/K7/8/4B3/8/8/8',
    'e4d5',
    'b',
    'The bishop switches escape squares. Moving the knight uncovers the queen’s line, but it no longer seals the corner.',
  ],
  [
    '6k1/8/2K1N3/5R1r/8/2Q5/8/8',
    'h5h7',
    'w',
    'The rook covers the queen’s landing square. Its new post also blocks its own king’s escape.',
  ],
  [
    'k7/1pK5/8/7N/8/6Q1/8/8',
    'c7b6',
    'b',
    'Even one king step changes the mating net. Use the queen to take away the newly open exit.',
  ],
  [
    'k5K1/1n1N4/8/3Q4/2R5/8/8/8',
    'd7c5',
    'w',
    'The knight gives up an escape square to protect a capture beside the king.',
  ],
  [
    '8/7k/4K3/6QN/8/4R3/8/8',
    'h5f4',
    'b',
    'The knight stops protecting the queen’s landing square and clears the rook’s file instead.',
  ],
] as const
export const pairCount = compositions.length

function mate(board: Chess) {
  const wins = board.moves({ verbose: true }).filter((m) => m.san.endsWith('#'))
  if (wins.length !== 1) throw Error('Expected one mate')
  return wins[0]
}

export function twin(Rules: Rules, index: number): Round {
  const [placement, shift, side, why] = compositions[index]
  const layout =
    side === 'w'
      ? placement
      : placement
          .split('/')
          .reverse()
          .join('/')
          .replace(/[A-Za-z]/g, (x) => (x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase()))
  const square = (s: string) => (side === 'w' ? s : s[0] + (9 - Number(s[1]))) as Square
  const from = square(shift.slice(0, 2)),
    to = square(shift.slice(2))
  const a = new Rules(layout + ' ' + side + ' - - 0 1'),
    b = new Rules(a.fen())
  const moving = b.remove(from)!
  if (b.get(to) || !b.put(moving, to)) throw Error('Invalid twin')
  const change =
    color(moving.color) + ' ' + names[moving.type] + ' moved from ' + from + ' to ' + to + '.'
  const first = mate(a),
    second = mate(b)
  const check = new Rules(b.fen())
  const old = play(check, first.lan)
  const escapes = check.moves({ verbose: true })
  if (!check.inCheck() || escapes.length !== 1 || first.lan === second.lan) throw Error('Invalid escape')
  const escape = escapes[0]
  return {
    steps: [
      {
        title: 'Board A',
        prompt: 'Find mate in one. Then one piece will change squares.',
        board: a,
        answer: first,
        mate: true,
      },
      {
        title: 'Escape on B',
        prompt: change + ' Now ' + old.san + ' has one reply. Play it.',
        board: check,
        answer: escape,
      },
      {
        title: 'Repair on B',
        prompt: 'Rewind. ' + old.san + ' allows ' + escape.san + '. Find the new mate in one.',
        board: b,
        answer: second,
        mate: true,
      },
    ],
    lesson: change + ' ' + why,
  }
}

// Consume only a completed review's legal moves, never the next human move as a substitute
// for a missing engine reply. Each branch starts from a new board.
export function switchback(Rules: Rules, row: Moment): Round {
  const start = new Rules(row.fen),
    punished = new Rules(row.fen),
    fixed = new Rules(row.fen)
  const actual = play(punished, row.played)
  if (start.isGameOver() || punished.isGameOver() || row.played === row.bestU) throw Error('No contrast')
  const reply = play(new Rules(punished.fen()), row.refutation)
  const better = play(fixed, row.bestU)
  const same = fixed.moves({ verbose: true }).find((m) => m.lan === reply.lan)
  const change = fixed.isCheckmate()
    ? 'The new move is checkmate.'
    : fixed.isDraw()
      ? 'The new move ends the game in a draw.'
      : !same
        ? 'The reply ' + reply.san + ' is no longer legal.'
        : reply.san.endsWith('#') && !same.san.endsWith('#')
          ? same.san + ' no longer mates.'
          : reply.captured && !same.captured
            ? 'The target on ' + reply.to + ' is gone.'
            : 'The reply ' +
              same.san +
              ' is still possible. Compare what the two moves leave on the board.'
  return {
    steps: [
      {
        title: 'Find the reply',
        prompt: color(actual.color) + ' played ' + actual.san + '. Find Crownforge’s reply.',
        board: punished,
        answer: reply,
      },
      {
        title: 'Rewind one move',
        prompt:
          'Instead of ' +
          actual.san +
          ', find the move Crownforge preferred for ' +
          color(actual.color) +
          '.',
        board: start,
        answer: better,
      },
    ],
    lesson: actual.san + ' allowed ' + reply.san + '. Crownforge preferred ' + better.san + '. ' + change,
  }
}

export function judge(step: Step, uci: string, Rules: Rules) {
  const next = new Rules(step.board.fen())
  const move = play(next, uci)
  const match = move.lan === step.answer.lan
  // A different immediate checkmate always wins, even if the recorded search chose another.
  if (match || next.isCheckmate())
    return { pass: true, next, note: move.san + (next.isCheckmate() ? ' · Checkmate.' : ' · Found it.') }
  if (!step.mate)
    return { pass: false, next, note: move.san + ' is legal. Try to match the reviewed line.' }
  const reply = next.moves()[0]
  return {
    pass: false,
    next,
    note: next.isStalemate()
      ? move.san + ' is stalemate. Look for a check.'
      : !next.inCheck()
        ? move.san + ' gives no check. Try again.'
        : move.san + ' allows ' + reply + '. Try again.',
  }
}
