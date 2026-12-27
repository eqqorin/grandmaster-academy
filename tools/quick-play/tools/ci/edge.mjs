import { randomBytes, randomUUID } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { Chess } from 'chess.js'
import { quickHandler } from '../../../../supabase/functions/academy-quick337/handler.mjs'
import { puzzles } from '../../../../supabase/functions/academy-quick337/positions.mjs'
import { daily, dayNumber, puzzles as source } from '../../src/rules.ts'
import { withPostgres } from './cluster.mjs'
const origin = 'https://academy.test'
export async function prepare(db) {
  const sql = await readFile(
    new URL('../../../../supabase/migrations/20261227040000_quick_play_337.sql', import.meta.url),
    'utf8'
  )
  const exec = (s) => (db.exec ? db.exec(s) : db.query(s))
  await exec(`create role service_role; create schema cron; create schema realtime;
 create function cron.schedule(text,text,text) returns integer language sql as 'select 1';
 create table realtime.sent(topic text);
 create function realtime.send(jsonb,text,text,boolean) returns void language sql as 'insert into realtime.sent values($3)';`)
  await exec(sql)
}
export function makeHandler(db, origin, member) {
  const rpc = async (op, hash, args) =>
    (
      await db.query('select public.academy_quick337($1,$2,$3::jsonb) as data', [
        op,
        hash,
        JSON.stringify(args),
      ])
    ).rows[0].data
  return quickHandler({ rpc, origin, member, puzzles, Chess })
}
if (import.meta.main)
  await withPostgres(
    async ({ admin: db }) => {
      await prepare(db)
      assert.deepEqual(source, puzzles)
      const account = randomUUID(),
        other = randomUUID()
      await db.query('insert into auth.users(id) values($1),($2)', [account, other])
      const handler = makeHandler(db, origin, async (token, id) => token === 'Bearer fixture-' + id)
      const create = () => randomBytes(32).toString('hex')
      async function request(proof, op, data = {}, status = 200, owner) {
        const out = await handler(
          new Request(origin, {
            method: 'POST',
            headers: {
              origin,
              'content-type': 'application/json',
              ...(owner ? { authorization: 'Bearer fixture-' + owner } : {}),
            },
            body: JSON.stringify({ proof, op, ...data }),
          })
        )
        assert.equal(out.status, status, op + ' status')
        return await out.json()
      }
      const users = [create(), create()]
      const ids = await Promise.all(users.map((k) => request(k, 'session').then((x) => x.id)))
      assert.notEqual(ids[0], ids[1])
      assert.equal((await request(users[0], 'session')).id, ids[0])
      await request(undefined, 'session', {}, 401)
      const command = (idx, ...args) => request(users[idx], ...args)
      const play = async (clock) => {
        assert.equal((await command(0, 'seek', { clock })).state.type, 'queued')
        const lobby = await command(1, 'sync', { initial: true })
        assert.equal(lobby.lobby.openings[clock], 1)
        const match = (await command(1, 'seek', { clock })).state
        assert.equal(match.type, 'game')
        assert.equal((await command(0, 'sync')).state.game.id, match.game.id)
        return { game: match.game.id, white: match.side === 'w' ? 1 : 0 }
      }
      const { game, white: w } = await play('10+0')
      const b = 1 - w
      await command(0, 'claim', { account, guest: ids[0], age13: true }, 409, account)
      await command(b, 'move', { game, move: 'e7e5', ply: 0 }, 409)
      await command(w, 'move', { game, move: 'e2e5', ply: 0 }, 400)
      const moves = ['f2f3', 'e7e5', 'g2g4', 'd8h4']
      const send = (i) =>
        command(i % 2 ? b : w, 'move', {
          game,
          move: moves[i],
          ply: i,
          result: 'w',
          reason: 'Checkmate',
        })
      await Promise.all([send(0), send(0)])
      assert.equal((await command(b, 'sync')).state.game.moves.length, 1)
      for (const i of [1, 2, 3]) await send(i)
      const result = await command(w, 'sync', { current: game })
      assert.equal(result.state.game.result, 'b')
      assert.equal(result.progress.total, 1)
      assert.equal(result.progress.ratings['10+0'], 988)
      assert.equal((await command(b, 'sync', { initial: true })).progress.ratings['10+0'], 1012)
      assert.equal((await command(w, 'sync')).state.type, 'idle')
      assert.equal((await db.query('select count(*) from realtime.sent')).rows[0].count, '5')
      console.log(
        'PASS matched guests, legal and duplicate moves, forced mate, score integrity and notification dispatch'
      )
      const m = await play('5+3')
      const after = await command(m.white, 'move', { game: m.game, ply: 0, move: 'd2d4' })
      assert(after.state.game.times.w > 300000)
      await command(m.white, 'resign', { game: m.game })
      const timed = await play('15+10')
      await db.query("update gma_quick.active set game=jsonb_set(game,'{since}','1'::jsonb)")
      await db.query('select gma_quick.housekeeping()')
      const lost = await command(timed.white, 'sync', { current: timed.game })
      assert.equal(lost.state.game.reason, 'Time expired')
      assert.equal(lost.progress.total, 3)
      console.log('PASS all clock presets, increment, resignation and unattended timeouts')
      const day = dayNumber()
      await command(w, 'solve', { day, rotation: 339, move: 'a1a1' }, 400)
      const move = daily(day)
        .moves({ verbose: true })
        .find((m) => m.san.endsWith('#')).lan
      const correct = await command(w, 'solve', { day, rotation: 339, move })
      assert(correct.progress.medals.includes('Daily mate'))
      const profile = { account, guest: ids[w], age13: true }
      await command(w, 'claim', { ...profile, age13: false }, 403, account)
      await command(w, 'claim', profile, 403, other)
      await command(b, 'claim', profile, 409, account)
      assert((await command(w, 'claim', profile, 200, account)).claimed)
      assert((await command(w, 'claim', profile, 200, account)).claimed)
      await command(w, 'claim', { ...profile, account: other }, 409, other)
      await command(w, 'session', {}, 410)
      const data = await command(w, 'library', { account }, 200, account)
      assert.equal(data.history.length, 3)
      assert.equal(data.sessions.length, 1)
      assert(data.medals.includes('Daily mate'))
      assert.equal((await command(w, 'library', { account: other }, 200, other)).history.length, 0)
      const priv = await db.query(
        "select has_function_privilege('anon','public.academy_quick337(text,text,jsonb)','EXECUTE') as anon,has_function_privilege('authenticated','public.academy_quick337(text,text,jsonb)','EXECUTE') as member,has_function_privilege('service_role','public.academy_quick337(text,text,jsonb)','EXECUTE') as backend"
      )
      assert.deepEqual(priv.rows[0], { anon: false, member: false, backend: true })
      console.log(
        'PASS puzzle verification, 13+ transfer, retry, account separation, restricted RPC grants'
      )
    },
    { edge: true }
  )
