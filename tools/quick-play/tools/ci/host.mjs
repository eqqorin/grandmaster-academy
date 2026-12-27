// Local HTTP-only Playwright fixture. Never publish this test process.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { prepare, makeHandler } from './edge.mjs'
const source = process.env.ACADEMY_SOURCE,
  overlay = process.env.ACADEMY_OVERLAY
if (!source || !overlay || process.env.NODE_ENV === 'production')
  throw Error('Test checkout and overlay required')
const origin = 'http://127.0.0.1:4174'
const account = '6b400a31-6d32-450d-92d6-57905169ff77'
const db = new PGlite()
await db.exec(
  'create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key)'
)
await db.query('insert into auth.users values($1)', [account])
await prepare(db)
const handler = makeHandler(
  db,
  origin,
  async (token, id) => token === 'Bearer fixture-approved' && id === account
)
const mime = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
}
let state = 'quick'
const host = createServer(async (req, res) => {
  const u = new URL(req.url, origin)
  if (req.headers.host !== '127.0.0.1:4174' || u.origin !== origin) {
    res.writeHead(400).end()
    return
  }
  if (
    req.method === 'POST' &&
    u.pathname === '/__fixture' &&
    req.headers['x-quick-fixture'] === 'test'
  ) {
    const phase = u.searchParams.get('phase')
    if (!['quick', 'unavailable', 'original', 'lost'].includes(phase)) {
      res.writeHead(400).end()
      return
    }
    state = phase
    res.writeHead(204).end()
    return
  }
  if (state === 'lost') {
    req.socket.destroy()
    return
  }
  if (state === 'unavailable') {
    res.writeHead(503, { 'cache-control': 'no-store' }).end('Fixture origin unavailable')
    return
  }
  if (req.method === 'POST' && u.pathname === '/functions/v1/academy-quick337') {
    let body = ''
    for await (const chunk of req) body += chunk
    const response = await handler(
      new Request(origin + u.pathname, { method: 'POST', headers: req.headers, body })
    )
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(await response.text())
    return
  }
  const path = (u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname).slice(1)
  if (!/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(path) || !mime[extname(path)]) {
    res.writeHead(404).end()
    return
  }
  let data
  if (path === 'config.js')
    data =
      'export const project="' +
      (u.searchParams.get('v') === 'quick337' ? origin : 'https://fixture.supabase.co') +
      '",publishable="sb_publishable_fixture"'
  else if (state === 'original') data = await readFile(join(source, path)).catch(() => null)
  else
    data = await readFile(join(overlay, path)).catch(() =>
      readFile(join(source, path)).catch(() => null)
    )
  if (!data) {
    res.writeHead(404).end()
    return
  }
  // Only the test document substitutes the provider origin. Browser tests intercept it locally.
  if (path === 'academy-shell.html' || path === 'index.html')
    data = data
      .toString()
      .replaceAll(/(https|wss):\/\/[a-z0-9]+\.supabase\.co/g, '$1://fixture.supabase.co')
  res.writeHead(200, { 'content-type': mime[extname(path)], 'cache-control': 'no-cache' })
  res.end(data)
})
host.on('upgrade', (_, socket) => socket.destroy())
host.listen(4174, '127.0.0.1')
