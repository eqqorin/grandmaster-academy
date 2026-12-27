import { randomUUID, randomInt } from 'node:crypto'
import { WebSocket } from 'ws'
import { clocks, daily, dayNumber, play, replay, remaining, other } from '../src/rules.ts'
import type { Clock, Feed, Game, Side, RequestMessage } from '../src/rules.ts'
import type { Seat, Store } from './db.ts'
type Seek = { clock: Clock; since: number }
function send(ws: WebSocket, msg: Feed) {
  if (ws.readyState !== WebSocket.OPEN) return
  if (ws.bufferedAmount > 128000) {
    ws.terminate()
    return
  }
  ws.send(JSON.stringify(msg))
}
export function advance(
  game: Game,
  side: Side,
  now: number,
  action: 'timeout' | 'resign' | { move: string; ply: number },
  position?: ReturnType<typeof replay>
) {
  const g = structuredClone(game)
  const turn: Side = g.moves.length % 2 ? 'b' : 'w'
  if (g.result) throw Error('Finished')
  g.times = remaining(game, now)
  g.since = now
  if (!g.times[turn]) {
    g.reason = 'Time expired'
    const opp = other(turn)
    const material = (position ?? replay(g.moves))
      .board()
      .flat()
      .filter((p) => p?.color === opp)
    g.result = material.length === 1 ? 'draw' : opp
  } else if (action === 'resign') {
    g.result = other(side)
    g.reason = 'Resignation'
  } else if (action !== 'timeout' && turn === side && g.moves.length === action.ply) {
    const board = position ?? replay(g.moves)
    play(board, action.move)
    g.moves.push(action.move)
    g.times[turn] += clocks[g.clock].inc * 1000
    if (board.isCheckmate()) {
      g.result = turn
      g.reason = 'Checkmate'
    } else if (board.isDraw()) {
      g.result = 'draw'
      g.reason = board.isStalemate()
        ? 'Stalemate'
        : board.isThreefoldRepetition()
          ? 'Repetition'
          : board.isInsufficientMaterial()
            ? 'Insufficient material'
            : '50-move rule'
    }
  } else throw Error('Position changed')
  return g
}
export class Arena {
  store: Store
  peers = new Map<string, Set<WebSocket>>()
  seeks = new Map<string, Seek>()
  seats = new Map<string, Seat>()
  // Keep one rules instance per live game. Discard it on any failed checkpoint.
  private positions = new WeakMap<Seat, ReturnType<typeof replay>>()
  busy = new Set<string>()
  dirty = false
  constructor(store: Store) {
    this.store = store
  }
  async restore() {
    for (const s of await this.store.restore()) this.place(s)
  }
  place(s: Seat) {
    this.seats.set(s.w, s)
    this.seats.set(s.b, s)
  }
  announce(id: string, msg: Feed) {
    this.peers.get(id)?.forEach((ws) => send(ws, msg))
  }
  async progress(id: string) {
    this.announce(id, { type: 'progress', progress: await this.store.progress(id) })
  }
  status(id: string) {
    const s = this.seats.get(id),
      seek = this.seeks.get(id)
    if (s)
      this.announce(id, { type: 'game', side: id === s.w ? 'w' : 'b', game: s.game, now: Date.now() })
    else if (seek) this.announce(id, { type: 'queued', ...seek })
    else this.announce(id, { type: 'idle' })
  }
  lobby(): Feed {
    const openings: Partial<Record<Clock, number>> = {}
    for (const { clock } of this.seeks.values()) openings[clock] = (openings[clock] || 0) + 1
    return { type: 'lobby', online: this.peers.size, openings }
  }
  tick() {
    if (this.dirty) {
      const lobby = this.lobby()
      for (const id of this.peers.keys()) this.announce(id, lobby)
      this.dirty = false
    }
    const now = Date.now()
    for (const [id, s] of this.seats)
      if (id === s.w && !this.busy.has(s.game.id)) {
        const times = remaining(s.game, now)
        if (!times.w || !times.b) void this.update(id, s, 'timeout').catch(() => {})
      }
  }
  async update(id: string, s: Seat, action: 'timeout' | 'resign' | { ply: number; move: string }) {
    if (this.busy.has(s.game.id)) throw Error('Busy')
    this.busy.add(s.game.id)
    try {
      const now = Date.now()
      const position = this.positions.get(s) ?? replay(s.game.moves)
      const game = advance(s.game, s.w === id ? 'w' : 'b', now, action, position)
      const receipts = await this.store.checkpoint({ ...s, game })
      this.positions.set(s, position)
      s.game = game
      this.status(s.w)
      this.status(s.b)
      if (game.result) {
        this.seats.delete(s.w)
        this.seats.delete(s.b)
        this.positions.delete(s)
        for (const progress of receipts ?? []) this.announce(progress.id, { type: 'progress', progress })
      }
    } catch (error) {
      this.positions.delete(s)
      throw error
    } finally {
      this.busy.delete(s.game.id)
    }
  }
  async seek(id: string, clock: Clock) {
    if (!Object.hasOwn(clocks, clock) || this.seats.has(id)) throw Error('Unavailable')
    this.seeks.delete(id)
    this.dirty = true
    const match = [...this.seeks].find(([pid, q]) => pid !== id && q.clock === clock)
    if (!match) {
      this.seeks.set(id, { clock, since: Date.now() })
      this.status(id)
      return
    }
    const [opp] = match
    this.seeks.delete(opp)
    const [w, b] = randomInt(2) ? [id, opp] : [opp, id]
    const time = clocks[clock].seconds * 1000
    const game: Game = {
      id: randomUUID(),
      clock,
      moves: [],
      since: Date.now(),
      times: { w: time, b: time },
    }
    const s = { w, b, game }
    this.place(s)
    this.busy.add(game.id)
    try {
      await this.store.start(s)
    } catch (e) {
      this.seats.delete(id)
      this.seats.delete(opp)
      this.status(opp)
      throw e
    } finally {
      this.busy.delete(game.id)
    }
    this.status(w)
    this.status(b)
  }
  async receive(id: string, m: RequestMessage) {
    const seat = this.seats.get(id)
    if (m.type === 'sync') {
      this.status(id)
      return this.progress(id)
    }
    if (m.type === 'cancel') {
      this.seeks.delete(id)
      this.dirty = true
      this.status(id)
      return
    }
    if (m.type === 'seek' && typeof m.clock === 'string') return this.seek(id, m.clock)
    if (m.type === 'solve' && !seat && m.day === dayNumber()) {
      const board = daily(m.day)
      play(board, m.move)
      if (!board.isCheckmate()) throw Error('No mate')
      await this.store.award(id)
      await this.progress(id)
      this.announce(id, { type: 'solved' })
      return
    }
    if (seat && (m.type === 'move' || m.type === 'resign') && m.game === seat.game.id)
      return this.update(id, seat, m.type === 'move' ? m : 'resign')
    throw Error('State changed')
  }
  disconnect(id: string) {
    this.seeks.delete(id)
    this.dirty = true
    for (const ws of this.peers.get(id) || []) ws.close(4001, 'Session closed')
  }
  attach(ws: WebSocket, id: string) {
    const sockets = this.peers.get(id) ?? new Set()
    if (sockets.size >= 6) return ws.close(4002)
    sockets.add(ws)
    this.peers.set(id, sockets)
    this.dirty = true
    let at = Date.now(),
      count = 0,
      live = true
    const ping = setInterval(() => {
      if (!live) {
        ws.terminate()
        return
      }
      live = false
      ws.ping()
    }, 15000)
    ws.on('pong', () => {
      live = true
    })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      clearInterval(ping)
      sockets.delete(ws)
      if (!sockets.size) {
        this.peers.delete(id)
        this.seeks.delete(id)
        this.dirty = true
      }
    })
    ws.on('message', async (body) => {
      if (Date.now() - at > 5000) {
        at = Date.now()
        count = 0
      }
      if (++count > 40) return ws.close(1008)
      try {
        await this.receive(id, JSON.parse(body.toString()))
      } catch {
        this.status(id)
        send(ws, { type: 'error', message: 'That action could not be saved. Please try again.' })
      }
    })
    send(ws, this.lobby())
    this.status(id)
    void this.progress(id).catch(() => ws.close(4001))
  }
}
