import { Chess } from 'chess.js'
export const clocks = {
  '10+0': { name: 'Rapid', seconds: 600, inc: 0 },
  '15+10': { name: 'Classical', seconds: 900, inc: 10 },
  '5+3': { name: 'Blitz', seconds: 300, inc: 3 },
} as const
export type Clock = keyof typeof clocks
export type Side = 'w' | 'b'
export type Outcome = Side | 'draw'
export interface Match {
  id: string
  clock: Clock
  moves: string[]
  side: Side
  result: Outcome
  ended: number
  reason: string
  change: number
}
export interface Progress {
  id: string
  ratings: Record<Clock, number>
  medals: string[]
  history: Match[]
  total: number
}
export interface Game {
  id: string
  clock: Clock
  moves: string[]
  times: Record<Side, number>
  since: number
  result?: Outcome
  reason?: string
}
export type Feed =
  | { type: 'lobby'; online: number; openings: Partial<Record<Clock, number>> }
  | { type: 'progress'; progress: Progress }
  | { type: 'queued'; clock: Clock; since: number }
  | { type: 'game'; side: Side; game: Game; now: number }
  | { type: 'idle' }
  | { type: 'error'; message: string }
  | { type: 'solved' }
export type RequestMessage =
  | { type: 'seek'; clock: Clock }
  | { type: 'cancel' }
  | { type: 'move'; game: string; ply: number; move: string }
  | { type: 'resign'; game: string }
  | { type: 'solve'; day: number; move: string }
  | { type: 'sync' }
export const other = (c: Side): Side => (c === 'w' ? 'b' : 'w')
export const dayNumber = () => Math.floor(Date.now() / 86400000)
export const puzzles = [
  '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
  'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
  '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1',
  'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2',
  '7k/6pp/8/8/8/3B4/8/4R1K1 w - - 0 1',
  'k7/8/2K5/8/8/8/8/1Q6 w - - 0 1',
  'r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
]
export function daily(day: number) {
  return new Chess(puzzles[day % puzzles.length])
}
export function play(chess: Chess, move: string) {
  if (typeof move !== 'string' || !/^([a-h][1-8]){2}[qrbn]?$/.test(move)) throw Error('Invalid move')
  return chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] })
}
export function replay(moves: string[]) {
  const game = new Chess()
  for (const move of moves) play(game, move)
  return game
}
export function remaining(g: Game, now: number) {
  const running: Side = g.moves.length % 2 ? 'b' : 'w'
  const times = { ...g.times }
  if (!g.result) times[running] = Math.max(0, times[running] - Math.max(0, now - g.since))
  return times
}
export function resultText(result: Outcome, side: Side) {
  return result === 'draw' ? 'Draw' : result === side ? 'You won' : 'You lost'
}
