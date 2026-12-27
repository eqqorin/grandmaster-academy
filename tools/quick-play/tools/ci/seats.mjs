import WebSocket from 'ws'
import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { performance } from 'node:perf_hooks'
if (!process.send) throw Error('Run from load.mjs only')
const [{ port, seats }] = await once(process, 'message')
assert([100, 500, 1000].includes(seats) && Number.isInteger(port))
const target = '127.0.0.1:' + port
const moves = 'e2e4 e7e5 g1f3 b8c6 f1c4 d7d6 b1c3 c8g4 f3e5 g4d1 c4f7 e8e7 c3d5'.split(' ')
const users = [],
  clocks = ['10+0', '15+10', '5+3']
const join = [],
  delivery = [],
  ack = [],
  finish = [],
  receipts = [],
  handshake = [],
  late = []
let expected = true,
  high = 0,
  errors = 0,
  closed = 0,
  acked = 0
const now = () => performance.now()
const summary = (xs) => {
  assert(xs.length)
  const sorted = [...xs].sort((a, b) => a - b)
  const q = (p) => Number(sorted[Math.ceil(p * sorted.length) - 1].toFixed(2))
  return { n: xs.length, median: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) }
}
const until = async (fn, label) => {
  const start = now()
  while (!fn()) {
    if (now() - start > 18000) throw Error('Timed out: ' + label)
    await wait(3)
  }
}
const origin = 'https://fixture.invalid'
async function open(idx) {
  const t = now()
  const r = await fetch('http://' + target + '/quick/session', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: '{}',
  })
  assert.equal(r.status, 200)
  const { id } = await r.json()
  const ws = new WebSocket('ws://' + target + '/quick/live', {
    origin,
    headers: { cookie: r.headers.get('set-cookie').split(';')[0] },
  })
  const p = { ws, id, idx, ready: false, ply: 0 }
  users[idx] = p
  ws.on('error', (err) => {
    throw err
  })
  ws.on('close', () => {
    closed++
    if (expected) throw Error('Early close')
  })
  ws.on('message', (msg) => {
    const received = now()
    const m = JSON.parse(msg)
    if (m.type === 'error') {
      errors++
      throw Error(m.message)
    }
    if (m.type === 'lobby') {
      high = Math.max(high, m.online)
      p.online = m.online
    }
    if (m.type === 'progress') {
      assert.equal(id, m.progress.id)
      if (!p.ready) {
        handshake.push(received - t)
        p.ready = true
        return
      }
      assert.equal(m.progress.total, 1)
      const event = m.progress.history[0]
      assert.equal(event.id, p.game)
      assert.deepEqual(event.moves, moves)
      assert.equal(event.result, 'w')
      assert.equal(event.reason, 'Checkmate')
      assert.equal(m.progress.ratings[p.clock], p.side === 'w' ? 1012 : 988)
      assert.equal(p.complete, undefined)
      p.complete = true
      receipts.push(received - p.match.sent)
    }
    if (m.type !== 'game') return
    const g = m.game
    if (!p.game) {
      assert.equal(g.moves.length, 0)
      p.game = g.id
      p.side = m.side
      p.clock = g.clock
      join.push(received - p.seekAt)
      return
    }
    assert.equal(p.game, g.id)
    assert.equal(p.side, m.side)
    assert.equal(g.moves.length, ++p.ply)
    assert.deepEqual(g.moves, moves.slice(0, p.ply))
    const elapsed = received - p.match.sent
    if (p.ply === moves.length) {
      assert.equal(g.result, 'w')
      assert.equal(g.reason, 'Checkmate')
    }
    if (p.match.mover === p) ack.push(elapsed)
    else {
      delivery.push(elapsed)
      if (g.result) finish.push(elapsed)
    }
    acked++
  })
  await until(() => p.ready, 'opening')
}
const watchdog = setTimeout(() => {
  throw Error('Local benchmark deadline')
}, 110000)
const t = now()
for (let i = 0; i < seats; i += 25) {
  await Promise.all(Array.from({ length: Math.min(seats - i, 25) }, (_, k) => open(i + k)))
}
await until(() => users.every((p) => p.online === seats), 'all peers visible')
assert.equal(high, seats)
const groups = new Map()
const at = now()
for (let i = 0; i < users.length; i++) {
  const p = users[i]
  p.seekAt = now()
  p.ws.send(JSON.stringify({ type: 'seek', clock: clocks[Math.floor(i / 2) % 3] }))
  if (i % 20 === 19) await wait(12)
}
await until(() => users.every((p) => p.game), 'matching')
for (const p of users) {
  if (!groups.has(p.game)) groups.set(p.game, {})
  const pair = groups.get(p.game)
  assert(!pair[p.side])
  pair[p.side] = p
  p.match = pair
}
assert.equal(groups.size, seats / 2)
const pairs = [...groups.values()]
const start = now(),
  period = 1000
async function match(pair, index) {
  for (let ply = 0; ply < moves.length; ply++) {
    const scheduled = start + period * (ply + index / pairs.length)
    if (scheduled > now()) await wait(scheduled - now())
    if (pair.w.ply !== ply || pair.b.ply !== ply)
      await until(() => pair.w.ply === ply && pair.b.ply === ply, 'prior move')
    const p = pair[ply % 2 ? 'b' : 'w']
    pair.mover = p
    pair.sent = now()
    late.push(Math.max(0, pair.sent - scheduled))
    p.ws.send(JSON.stringify({ type: 'move', game: p.game, move: moves[ply], ply }))
  }
}
await Promise.all(pairs.map(match))
await until(() => users.every((p) => p.complete), 'all result receipts')
const end = now()
assert.equal(acked, seats * moves.length)
assert.equal(delivery.length, (seats * moves.length) / 2)
assert.equal(ack.length, delivery.length)
assert.equal(receipts.length, seats)
const report = {
  players: seats,
  matches: groups.size,
  finished: finish.length,
  errors,
  unexpectedCloses: closed,
  frequency: 'one ply/game/second, evenly staggered',
  movesPerSecond: Number(((delivery.length * 1000) / (end - start)).toFixed(1)),
  setupMs: Math.round(at - t),
  matchmakingMs: Math.round(start - at),
  handshakeMs: summary(handshake),
  pairingMs: summary(join),
  moveToOpponentMs: summary(delivery),
  moveToSenderMs: summary(ack),
  mateToOpponentMs: summary(finish),
  mateToReceiptMs: summary(receipts),
  scheduleDelayMs: summary(late),
}
expected = false
users.forEach((p) => p.ws.close())
await until(() => closed === seats, 'clean disconnect')
clearTimeout(watchdog)
process.send(report, () => process.disconnect())
