import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { Store, localDB } from '../server/db.ts'
import { advance, Arena } from '../server/arena.ts'
import { service } from '../server/main.ts'
import { GuestSession } from '../src/guestSession.ts'
import { daily, other, puzzles, play, replay } from '../src/rules.ts'
import type { Game } from '../src/rules.ts'
import type { Member } from '../src/guestSession.ts'
const one = randomUUID(),
  two = randomUUID()
let store: Store
before(async () => {
  store = new Store(await localDB(undefined, [one, two]))
})
after(async () => {
  await store.db.close()
})
const game = (): Game => ({
  id: randomUUID(),
  moves: [],
  clock: '5+3',
  times: { w: 300000, b: 300000 },
  since: 500,
})
test('daily positions are legal for the defending side and have a unique mate', () => {
  assert.equal(puzzles.length, 365)
  assert.equal(new Set(puzzles).size, 365)
  for (let i = 0; i < puzzles.length; i++) {
    const board = daily(i)
    assert.equal(
      board.isAttacked(board.findPiece({ color: other(board.turn()), type: 'k' })[0], board.turn()),
      false
    )
    const mates = board.moves({ verbose: true }).filter((m) => m.san.endsWith('#'))
    assert.equal(mates.length, 1)
    play(board, mates[0].lan)
    assert.ok(board.isCheckmate())
  }
})
test('clock, increment, turn, timeout and move sequence', () => {
  const c = game(),
    move = { move: 'e2e4', ply: 0 }
  assert.throws(() => advance(c, 'b', 1500, move))
  assert.throws(() => advance(c, 'w', 1500, { ...move, move: 'e2e5' }))
  const after = advance(c, 'w', 1500, move)
  assert.equal(after.times.w, 302000)
  assert.equal(after.times.b, 300000)
  assert.throws(() => advance(after, 'b', 2500, { move: 'e7e5', ply: 0 }))
  assert.equal(advance(after, 'b', 301500, { move: 'e7e5', ply: 1 }).result, 'w')
  assert.equal(advance(after, 'w', 1600, 'resign').result, 'b')
})
test('legal castling, en passant and underpromotion', () => {
  const castle = replay(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1g1'])
  assert.equal(castle.get('f1')?.type, 'r')
  assert.equal(replay(['e2e4', 'a7a5', 'e4e5', 'd7d5', 'e5d6']).get('d5'), undefined)
  assert.equal(
    replay(['a2a4', 'h7h5', 'a4a5', 'h5h4', 'a5a6', 'h4h3', 'a6b7', 'h3g2', 'b7a8n']).get('a8')?.type,
    'n'
  )
})
test('restart, scoring atomicity and a single owner after retried claims', async () => {
  const w = await store.session(''),
    b = await store.session(''),
    s = { w: w.id, b: b.id, game: game() }
  await store.start(s)
  assert.equal(await store.claim(w.proof, w.id, one), false)
  s.game = advance(s.game, 'w', 1000, { move: 'e2e4', ply: 0 })
  await store.checkpoint(s)
  const restored = new Arena(store)
  await restored.restore()
  assert.deepEqual(restored.seats.get(s.w)?.game, s.game)
  s.game = advance(s.game, 'b', 1500, 'resign')
  await store.checkpoint(s)
  await store.checkpoint(s)
  assert.equal((await store.progress(w.id)).total, 1)
  assert.equal((await store.progress(w.id)).ratings['5+3'], 1012)
  assert.equal((await store.progress(b.id)).ratings['5+3'], 988)
  await store.award(w.id)
  await store.award(w.id)
  assert.equal(await store.claim(b.proof, w.id, one), false)
  assert.equal(await store.claim(w.proof, w.id, one), true)
  assert.equal(await store.claim(w.proof, w.id, one), true)
  assert.equal(await store.claim(w.proof, w.id, two), false)
  assert.equal(await store.identify(w.proof), undefined)
  const saved = await store.library(one)
  assert.equal(saved.history.length, 1)
  assert.equal(saved.sessions.length, 1)
  assert.deepEqual(saved.medals.sort(), ['Daily mate', 'Quick Play win'])
  assert.equal((await store.library(two)).history.length, 0)
  assert.equal((await store.restore()).length, 0)
})
function disk() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
    removeItem: (k: string) => {
      map.delete(k)
    },
  }
}
test('real request, cookie, claim, library, retry after lost acknowledgment with synthetic verified identity', async () => {
  const origin = 'http://127.0.0.1'
  const { server } = await service(store, origin, async (t) => (t === 'verified' ? two : null))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const addr = server.address()
  assert(addr && typeof addr === 'object')
  const base = origin + ':' + addr.port
  const cache = disk()
  let cookie = '',
    lost = true
  const local: typeof fetch = async (path, init) => {
    const res = await fetch(base + path, { ...init, headers: { ...init?.headers, origin, cookie } })
    if (res.headers.has('set-cookie')) {
      const header = res.headers.get('set-cookie')!
      assert.match(header, /HttpOnly/)
      cookie = header.split(';')[0]
    }
    if (path === '/quick/claim' && res.ok && lost) {
      lost = false
      throw Error('simulated loss')
    }
    return res
  }
  try {
    const client = new GuestSession(cache, local)
    const id = await client.open()
    assert.equal(id, await client.open())
    await store.award(id)
    client.record(await store.progress(id))
    assert.equal(client.prepareSignup(), true)
    const member: Member = {
      account: two,
      age13: true,
      newlyCreated: true,
      access: async () => 'verified',
    }
    assert.equal(await client.merge({ ...member, age13: false }), false)
    assert.equal(await client.merge({ ...member, newlyCreated: false }), false)
    await assert.rejects(client.merge({ ...member, access: async () => 'unconfirmed' }), /403/)
    await assert.rejects(client.merge(member), /simulated loss/)
    assert.ok(client.cached())
    const resume = new GuestSession(cache, local)
    assert.equal(await resume.merge({ ...member, account: one }), false)
    assert.equal(await resume.merge({ ...member, newlyCreated: false }), true)
    assert.equal(resume.cached(), undefined)
    assert.equal(await resume.merge(member), false)
    const library = await resume.library(member)
    assert.deepEqual(library.medals, ['Daily mate'])
    assert.equal(library.sessions.length, 1)
    assert.notEqual(await resume.open(), id)
  } finally {
    server.close()
    await once(server, 'close')
  }
})
test('no storage still permits ephemeral games', async () => {
  const tmp = await store.session('')
  const s = new GuestSession(
    {
      getItem: () => {
        throw Error()
      },
      setItem: () => {
        throw Error()
      },
      removeItem: () => {
        throw Error()
      },
    },
    async () => Response.json({ id: tmp.id })
  )
  assert.equal(await s.open(), tmp.id)
  s.record(await store.progress(tmp.id))
  assert.equal(s.progress?.id, tmp.id)
  assert.equal(s.prepareSignup(), false)
  assert.equal(s.persistent, false)
})
test('more than one browser can merge without replacing earlier records', async () => {
  const current = await store.library(one)
  const extra = await store.session('')
  await store.award(extra.id)
  assert.equal(await store.claim(extra.proof, extra.id, one), true)
  const now = await store.library(one)
  assert.equal(now.sessions.length, current.sessions.length + 1)
  assert.deepEqual(now.history, current.history)
  assert.deepEqual(now.medals.sort(), current.medals.sort())
})

test('auth client requires confirmed email and a completed Academy profile', async () => {
  const { academyIdentity } = await import('../server/identity.ts')
  const original = globalThis.fetch
  let state = 'verified'
  const calls: string[] = []
  globalThis.fetch = async (path, init) => {
    const target = new URL(String(path)).pathname
    calls.push(target)
    const headers = new Headers(init?.headers)
    assert.equal(headers.get('authorization'), 'Bearer fixture')
    assert.equal(headers.get('apikey'), 'sb_publishable_fixture')
    if (target === '/auth/v1/user')
      return Response.json({
        id: one,
        is_anonymous: state === 'anonymous',
        email_confirmed_at: state === 'unconfirmed' ? null : new Date().toISOString(),
      })
    if (target === '/rest/v1/rpc/academy_membership')
      return Response.json({
        verified: state !== 'denied',
        handle: state === 'incomplete' ? null : 'Example',
      })
    throw Error('Unexpected URL')
  }
  try {
    const verify = academyIdentity('https://example.supabase.co', 'sb_publishable_fixture')
    assert.equal(await verify('fixture'), one)
    assert.deepEqual(calls, ['/auth/v1/user', '/rest/v1/rpc/academy_membership'])
    for (state of ['anonymous', 'unconfirmed', 'incomplete', 'denied'])
      assert.equal(await verify('fixture'), null)
  } finally {
    globalThis.fetch = original
  }
})
test('a failed move checkpoint restores the last position and a retry can still checkmate', async () => {
  const a = await store.session(''),
    b = await store.session('')
  const arena = new Arena(store)
  await arena.seek(a.id, '15+10')
  await arena.seek(b.id, '15+10')
  const s = arena.seats.get(a.id)!
  const original = store.checkpoint.bind(store)
  const move = (player: string, ply: number, move: string) =>
    arena.receive(player, { type: 'move', game: s.game.id, ply, move })
  await move(s.w, 0, 'f2f3')
  store.checkpoint = async () => {
    throw Error('Synthetic outage')
  }
  try {
    await assert.rejects(move(s.b, 1, 'e7e5'), /Synthetic outage/)
    assert.deepEqual(s.game.moves, ['f2f3'])
  } finally {
    store.checkpoint = original
  }
  await move(s.b, 1, 'e7e5')
  await move(s.w, 2, 'g2g4')
  await move(s.b, 3, 'd8h4')
  assert.equal(s.game.result, 'b')
  const winner = await store.progress(s.b)
  assert.deepEqual(winner.history[0].moves, ['f2f3', 'e7e5', 'g2g4', 'd8h4'])
  assert.equal(winner.history[0].change, 12)
  assert.deepEqual(winner.medals, ['Quick Play win', 'Live checkmate'])
})
test('draw by repetition survives restart and uses both pre-match ratings', async () => {
  const w = (await store.session('')).id,
    b = (await store.session('')).id
  const id = randomUUID()
  await store.db.query(
    "update gma_quick.guests set ratings=jsonb_set(ratings,'{10+0}','1200') where id=$1",
    [w]
  )
  await store.start({ w, b, game: { ...game(), id, since: Date.now(), clock: '10+0' } })
  let arena = new Arena(store)
  const moves = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']
  for (const [ply, move] of moves.entries()) {
    if (ply === 0 || ply === 5) {
      arena = new Arena(store)
      await arena.restore()
    }
    await arena.receive(ply % 2 ? b : w, { type: 'move', game: id, ply, move })
  }
  const white = await store.progress(w),
    black = await store.progress(b)
  assert.equal(white.history[0].result, 'draw')
  assert.equal(white.history[0].reason, 'Repetition')
  assert.equal(white.ratings['10+0'], 1194)
  assert.equal(black.ratings['10+0'], 1006)
  assert.equal(white.total, 1)
  assert.equal(black.total, 1)
})
test('conflicting final checkpoint rolls back both seats and preserves active game', async () => {
  const w = (await store.session('')).id,
    b = (await store.session('')).id
  const s = { w, b, game: game() }
  await store.start(s)
  const end = advance(s.game, 'w', 1000, 'resign')
  await assert.rejects(
    store.checkpoint({ ...s, game: { ...end, moves: ['e2e4', 'e7e5'] } }),
    /Invalid final checkpoint/
  )
  assert.ok((await store.restore()).some((saved) => saved.game.id === s.game.id))
  assert.equal((await store.progress(w)).total, 0)
  assert.equal((await store.progress(b)).total, 0)
  await store.checkpoint({ ...s, game: end })
  await assert.rejects(
    store.checkpoint({ ...s, game: { ...end, result: 'w' } }),
    /conflicting completion/
  )
  assert.equal((await store.progress(w)).total, 1)
  assert.equal((await store.progress(b)).total, 1)
})
