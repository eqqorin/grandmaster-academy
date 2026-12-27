import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import type { Game, Progress } from '../src/rules.ts'
export type Seat = { w: string; b: string; game: Game }
type Rows = Record<string, any>[]
type Query = (sql: string, params?: unknown[]) => Promise<Rows>
type Database = {
  query: Query
  transaction: <T>(fn: (q: Query) => Promise<T>) => Promise<T>
  close: () => Promise<void>
}
export async function localDB(path?: string, fixtures: string[] = []): Promise<Database> {
  const db = new PGlite(path)
  if (!(await db.query("select 1 from pg_namespace where nspname='gma_quick'")).rows.length) {
    // Development only. Stand in for Supabase's predefined roles and FK target.
    await db.exec(
      'create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);'
    )
    await db.exec(await readFile(new URL('../db/setup.sql', import.meta.url), 'utf8'))
  }
  await db.exec(await readFile(new URL('../db/finish.sql', import.meta.url), 'utf8'))
  for (const id of fixtures) await db.query('insert into auth.users values($1)', [id])
  await db.exec('set role gma_quick_service')
  return {
    query: async (s, p) => (await db.query<Record<string, any>>(s, p)).rows,
    transaction: (fn) =>
      db.transaction((tx) => fn(async (s, p) => (await tx.query<Record<string, any>>(s, p)).rows)),
    close: () => db.close(),
  }
}
export async function productionDB(url: string): Promise<Database> {
  const parsed = new URL(url)
  if ([...parsed.searchParams.keys()].some((key) => key.startsWith('ssl')))
    throw Error('Configure TLS with PG_CA_FILE instead of URI overrides')
  const pool = new pg.Pool({
    connectionString: url,
    max: 8,
    connectionTimeoutMillis: 5000,
    statement_timeout: 7000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    ssl: {
      rejectUnauthorized: true,
      ca: process.env.PG_CA_FILE ? await readFile(process.env.PG_CA_FILE, 'utf8') : undefined,
    },
  })
  pool.on('error', () => console.error('Postgres connection failed'))
  const lease = await pool.connect()
  lease.on('error', () => process.exit(1))
  try {
    const lock = await lease.query(
      "select pg_try_advisory_lock(71284711) as acquired,has_table_privilege('gma_quick.guests','UPDATE') as allowed, to_regprocedure('gma_quick.finish_match(uuid,uuid,uuid,jsonb)') is not null as finish_ready"
    )
    if (!lock.rows[0]?.finish_ready) throw Error('Apply db/finish.sql before starting Quick Play')
    if (!lock.rows[0]?.acquired || !lock.rows[0]?.allowed)
      throw Error('Missing private grants or another quick play service is running')
  } catch (error) {
    lease.release(true)
    await pool.end()
    throw error
  }
  return {
    query: async (s, p) => (await pool.query(s, p)).rows,
    transaction: async (fn) => {
      const c = await pool.connect()
      try {
        await c.query('begin')
        const r = await fn(async (s, p) => (await c.query(s, p)).rows)
        await c.query('commit')
        return r
      } catch (err) {
        await c.query('rollback').catch(() => {})
        throw err
      } finally {
        c.release()
      }
    },
    close: async () => {
      lease.release(true)
      await pool.end()
    },
  }
}
const hash = (proof: string) => createHash('sha256').update(proof).digest('hex')
const live =
  'owner_id is null and (expires>now() or exists (select 1 from gma_quick.active a where id in (a.white_id,a.black_id)))'
export class Store {
  db: Database
  constructor(db: Database) {
    this.db = db
  }
  async session(proof: string) {
    const old = await this.identify(proof)
    if (old) return { id: old, proof }
    proof = randomBytes(32).toString('hex')
    const id = randomUUID()
    await this.db.query('insert into gma_quick.guests (id,proof) values ($1,$2)', [id, hash(proof)])
    return { id, proof }
  }
  async identify(proof: string): Promise<string | undefined> {
    if (!proof) return
    return (
      await this.db.query('select id from gma_quick.guests where proof=$1 and ' + live, [hash(proof)])
    )[0]?.id
  }
  async progress(id: string): Promise<Progress> {
    const [g] = await this.db.query(
      'select id,ratings,medals,games as total from gma_quick.guests where id=$1 and ' + live,
      [id]
    )
    if (!g) throw Error('Session ended')
    const entries = await this.db.query(
      'select entry from gma_quick.history where guest_id=$1 order by ended desc limit 30',
      [id]
    )
    return { ...g, history: entries.map((r) => r.entry) } as Progress
  }
  async award(id: string) {
    await this.db.query(
      "update gma_quick.guests set medals=array_append(medals,'Daily mate') where id=$1 and not ('Daily mate'=any(medals)) and " +
        live,
      [id]
    )
  }
  async claim(proof: string, id: string, owner: string) {
    // Same verified owner may retry a lost response. Never take match or rating data from the browser.
    return this.db.transaction(async (q) => {
      const [r] = await q(
        'select owner_id,expires>now() as valid from gma_quick.guests where id=$1 and proof=$2 for update',
        [id, hash(proof)]
      )
      if (!r) return false
      if (r.owner_id) return r.owner_id === owner
      if (
        !r.valid ||
        (await q('select 1 from gma_quick.active where $1 in (white_id,black_id)', [id])).length
      )
        return false
      await q('update gma_quick.guests set owner_id=$2,claimed=now() where id=$1', [id, owner])
      return true
    })
  }
  async library(owner: string, offset = 0) {
    const sessions = await this.db.query(
      'select id,ratings,medals,games as total from gma_quick.guests where owner_id=$1 order by claimed desc',
      [owner]
    )
    const history = await this.db.query(
      'select h.entry from gma_quick.history h join gma_quick.guests g on h.guest_id=g.id where owner_id=$1 order by h.ended desc,h.game_id limit 30 offset $2',
      [owner, offset]
    )
    return {
      sessions,
      medals: [...new Set(sessions.flatMap((s) => s.medals))],
      history: history.map((h) => h.entry),
    }
  }
  async prune() {
    await this.db.query(
      'delete from gma_quick.guests where owner_id is null and expires<=now() and not exists(select 1 from gma_quick.active a where id in (a.white_id,a.black_id))'
    )
  }
  async restore() {
    return (await this.db.query(
      'select white_id as w,black_id as b,game from gma_quick.active'
    )) as Seat[]
  }
  async start(s: Seat) {
    await this.db.transaction(async (q) => {
      const users = await q(
        'select id from gma_quick.guests where id in ($1,$2) and owner_id is null and expires>now() order by id for update',
        [s.w, s.b]
      )
      if (users.length !== 2) throw Error('Session expired')
      if (
        (
          await q('select 1 from gma_quick.active where white_id in ($1,$2) or black_id in ($1,$2)', [
            s.w,
            s.b,
          ])
        ).length
      )
        throw Error('Player busy')
      await q('insert into gma_quick.active values($1,$2,$3,$4)', [
        s.game.id,
        s.w,
        s.b,
        JSON.stringify(s.game),
      ])
    })
  }
  async checkpoint(s: Seat) {
    const g = s.game
    if (!g.result) {
      if (
        !(
          await this.db.query('update gma_quick.active set game=$2 where game_id=$1 returning game_id', [
            g.id,
            JSON.stringify(g),
          ])
        ).length
      )
        throw Error('Missing game')
      return
    }
    const rows = await this.db.query('select gma_quick.finish_match($1,$2,$3,$4) as progress', [
      g.id,
      s.w,
      s.b,
      JSON.stringify(g),
    ])
    return rows.map((row) => row.progress as Progress)
  }
}
