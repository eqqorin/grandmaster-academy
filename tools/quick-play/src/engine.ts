import { Chess } from 'chess.js'
import type { Moment } from './drills/rounds.ts'
export type Evaluation = { move: string; score: number; depth: number }
export class Engine {
  worker?: Worker
  pending?: (error: Error) => void
  stop() {
    this.worker?.terminate()
    this.worker = undefined
    this.pending?.(new DOMException('Search cancelled', 'AbortError'))
    this.pending = undefined
  }
  async evaluate(board: Chess, depth: number | 'play' = 4): Promise<Evaluation> {
    if (board.isGameOver()) return { move: '', score: board.isCheckmate() ? -100000 : 0, depth: 0 }
    if (this.pending) throw Error('Search in progress')
    const fresh = !this.worker
    const w = (this.worker ??= new Worker('/src/engine/uciWorker.js'))
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => fail(Error('Crownforge timed out')), 20000)
      const done = () => {
        clearTimeout(timer)
        w.onmessage = null
        w.onerror = null
        this.pending = undefined
      }
      const fail = (e: Error) => {
        done()
        w.terminate()
        if (this.worker === w) this.worker = undefined
        reject(e)
      }
      this.pending = fail
      let score: number | undefined,
        reached = 0
      w.onerror = () => fail(Error('Crownforge failed to load'))
      w.onmessage = ({ data }) => {
        for (const line of String(data).split('\n')) {
          if (line === 'uciok') {
            w.postMessage('setoption name Hash value 16')
            w.postMessage('isready')
          } else if (line === 'readyok') {
            w.postMessage('position fen ' + board.fen())
            w.postMessage(depth === 'play' ? 'go movetime 900' : 'go depth ' + depth)
          } else if (line.startsWith('info depth')) {
            const match = line.match(/depth (\d+).*?score (cp|mate) (-?\d+)/)
            if (match) {
              reached = Number(match[1])
              const n = Number(match[3])
              score = match[2] === 'mate' ? Math.sign(n) * (100000 - Math.abs(n)) : n
            }
          } else if (line.startsWith('bestmove ')) {
            const move = line.split(' ')[1]
            if (score === undefined || !board.moves({ verbose: true }).some((m) => m.lan === move)) {
              fail(Error('No evaluation'))
              return
            }
            done()
            resolve({ move, score, depth: reached })
          }
        }
      }
      w.postMessage(fresh ? 'uci' : 'isready')
    })
  }
}
export type TurningPoint = {
  fen: string
  actual: string
  better: string
  loss: number
  ply: number
  choice: string
}
export async function review(
  game: Chess,
  engine: Engine,
  progress: (n: number, total: number) => void,
  loser?: 'w' | 'b'
) {
  const moves = game.history({ verbose: true })
  if (!moves.length || moves.length > 600) throw Error('Choose a game with 1–600 moves.')
  const board = new Chess(moves[0].before)
  let before = await engine.evaluate(board)
  let worst: TurningPoint | undefined
  const moments: (Moment & { loss: number })[] = []
  for (const [i, m] of moves.entries()) {
    const choice = board.moves({ verbose: true }).find((x) => x.lan === before.move)!
    board.move(m.san)
    const after = await engine.evaluate(board)
    const loss = choice.lan === m.lan ? 0 : Math.max(0, before.score + after.score)
    // Preserve the opponent's actual engine reply before advancing the search.
    if (loss >= 65 && after.move && (!loser || m.color === loser)) {
      moments.push({ fen: m.before, played: m.lan, bestU: choice.lan, refutation: after.move, loss })
    }
    if ((!loser || m.color === loser) && (!worst || loss > worst.loss)) {
      worst = { fen: m.before, actual: m.san, better: choice.san, choice: choice.lan, loss, ply: i + 1 }
    }
    before = after
    progress(i + 1, moves.length)
  }
  if (!worst) throw Error('No move to replay.')
  return { ...worst, moments: moments.sort((a, b) => b.loss - a.loss) }
}
