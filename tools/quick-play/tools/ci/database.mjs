import { withPostgres } from './cluster.mjs'
import { Arena } from '../../server/arena.ts'
import { productionDB } from '../../server/db.ts'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
await withPostgres(async ({ store, accounts, info, reopen, url }) => {
  console.log('Disposable database', info)
  const [owner, other] = accounts
  const guest = await store.session(''),
    opponent = await store.session('')
  const a = new Arena(store)
  await a.seek(guest.id, '5+3')
  await a.seek(opponent.id, '5+3')
  const seat = a.seats.get(guest.id)
  assert.ok(seat && a.seats.size === 2)
  const id = seat.game.id
  await a.receive(seat.w, { type: 'move', game: id, ply: 0, move: 'e2e4' })
  assert.equal(await store.claim(guest.proof, guest.id, owner), false)
  await reopen()
  const restored = new Arena(store)
  await restored.restore()
  assert.deepEqual(restored.seats.get(guest.id).game.moves, ['e2e4'])
  assert.equal(restored.seats.get(guest.id).game.id, id)
  await restored.receive(seat.b, { type: 'resign', game: id })
  assert.equal(restored.seats.size, 0)
  const won = await store.progress(seat.w)
  assert.equal(won.ratings['5+3'], 1012)
  assert.equal(won.total, 1)
  assert.equal((await store.progress(seat.b)).ratings['5+3'], 988)
  console.log('PASS active-game restart, resumed move list, game closure and per-seat rating changes')
  await Promise.all([store.award(guest.id), store.award(guest.id)])
  const claims = await Promise.all([owner, other].map((id) => store.claim(guest.proof, guest.id, id)))
  assert.equal(claims.filter(Boolean).length, 1)
  const who = claims.indexOf(true)
  assert.equal(await store.claim(guest.proof, guest.id, accounts[who]), true)
  const library = await store.library(accounts[who])
  assert.equal(library.sessions.length, 1)
  assert.equal(library.history.length, 1)
  assert.equal(library.medals.filter((m) => m === 'Daily mate').length, 1)
  assert.equal((await store.library(accounts[1 - who])).history.length, 0)
  console.log('PASS concurrent transfer, same-owner retry, medals, history and account separation')
  const expired = await store.session('')
  await store.db.query("update gma_quick.guests set expires=now()-interval '1 second' where id=$1", [
    expired.id,
  ])
  await store.prune()
  assert.equal(await store.identify(expired.proof), undefined)
  assert.equal((await store.library(accounts[who])).history.length, 1)
  console.log('PASS expiry cleanup retains imported records')
  await assert.rejects(productionDB(url), /another quick play service/)
  console.log('PASS single coordinator lease')
})
