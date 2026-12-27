import { createServer } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { WebSocketServer } from 'ws'
import { Arena } from './arena.ts'
import { Store, localDB, productionDB } from './db.ts'
import { academyIdentity } from './identity.ts'
import type { Verify } from './identity.ts'

const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
}
const validId = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)
export async function service(store: Store, origin: string, verify: Verify | null) {
  const secure = origin.startsWith('https:')
  const key = secure ? '__Host-gma-quick' : 'gma-quick-local'
  const cookie = (req: IncomingMessage) =>
    req.headers.cookie
      ?.split('; ')
      .find((p) => p.startsWith(key + '='))
      ?.slice(key.length + 1) || ''
  const arena = new Arena(store)
  await arena.restore()
  const buckets = new Map<string, { start: number; count: number }>()
  function limited(req: IncomingMessage) {
    const ip = req.socket.remoteAddress || ''
    let slot = buckets.get(ip)
    if (!slot || Date.now() - slot.start > 60000) {
      slot = { start: Date.now(), count: 0 }
      buckets.set(ip, slot)
    }
    return ++slot.count > (secure ? 6000 : 300)
  }
  const timer = setInterval(() => arena.tick(), 250)
  const gc = setInterval(() => {
    for (const [ip, v] of buckets) if (Date.now() - v.start > 60000) buckets.delete(ip)
    void store.prune().catch(() => console.error('Cleanup failed'))
  }, 3600000)
  const server = createServer(async (req, res) => {
    function reply(status: number, payload: object = {}) {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(payload))
    }
    res.setHeader('cache-control', 'no-store')
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('referrer-policy', 'no-referrer')
    res.setHeader(
      'content-security-policy',
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' " +
        origin.replace(/^http/, 'ws') +
        "; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"
    )
    try {
      const url = new URL(req.url || '/', origin),
        path = url.pathname
      if (req.method === 'POST') {
        if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json')
          return reply(403)
        if (limited(req)) return reply(429)
        let raw = ''
        for await (const chunk of req) {
          raw += chunk
          if (raw.length > 1024) return reply(413)
        }
        let body
        try {
          body = JSON.parse(raw)
        } catch {
          return reply(400)
        }
        const proof = cookie(req)
        if (path === '/quick/session') {
          const result = await store.session(proof)
          res.setHeader(
            'set-cookie',
            key +
              '=' +
              result.proof +
              '; Max-Age=691200; Path=/; SameSite=Lax; HttpOnly' +
              (secure ? '; Secure' : '')
          )
          return reply(200, { id: result.id })
        }
        if (path === '/quick/claim' || path === '/quick/library') {
          if (!verify) return reply(503)
          const bearer = req.headers.authorization?.match(/^Bearer ([^ ]+)$/)?.[1]
          const owner = bearer ? await verify(bearer) : null
          if (!owner || owner !== body?.account) return reply(403)
          if (path === '/quick/library')
            return reply(
              200,
              await store.library(
                owner,
                Number.isSafeInteger(body.offset) && body.offset > 0 ? body.offset : 0
              )
            )
          if (!proof || !validId(body.guest) || body.age13 !== true) return reply(400)
          if (!(await store.claim(proof, body.guest, owner))) return reply(409)
          arena.disconnect(body.guest)
          return reply(200, { guest: body.guest, account: owner, claimed: true })
        }
        return reply(404)
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405)
      // Production serves the integrated Academy shell via the existing static origin.
      if (secure && !path.startsWith('/quick/')) return reply(404)
      if (
        !secure &&
        /^\/(?:terms|privacy|demo|families|coaches|game-review|lessons\/[a-z-]+|study-room\/[a-z-]+)\/$/.test(
          path
        )
      ) {
        res.writeHead(302, { location: 'https://gmacademy.app' + path })
        res.end()
        return
      }
      if (path === '/' && (url.searchParams.has('account') || url.searchParams.has('join')))
        return serveAuth()
      function serveAuth() {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end(
          '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Academy account</title><main style="margin:10vw auto;max-width:30rem;font:18px system-ui"><h1>Academy account</h1><p>This local build has no sign-in provider. The integrated site uses GM Academy’s verified account flow for players aged 13 and older.</p><a href="/">Return to play</a></main>'
        )
      }
      const relative = path.endsWith('/') ? path + 'index.html' : path
      if (!/^\/[a-zA-Z0-9_./-]+$/.test(relative) || relative.includes('..')) return reply(404)
      const file = resolve('dist', '.' + relative)
      let data
      try {
        data = await readFile(file)
      } catch {
        return reply(404)
      }
      res.writeHead(200, {
        'content-type': mime[extname(file)] || 'application/octet-stream',
        'cache-control':
          path.endsWith('.woff2') || path.endsWith('.wasm') ? 'public,max-age=604800' : 'no-cache',
      })
      res.end(data)
    } catch {
      if (!res.headersSent) reply(503)
      else res.end()
    }
  })
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false })
  server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    if (req.url !== '/quick/live' || req.headers.origin !== origin || limited(req)) {
      socket.destroy()
      return
    }
    try {
      const id = await store.identify(cookie(req))
      if (!id) {
        socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
        socket.destroy()
        return
      }
      wss.handleUpgrade(req, socket, head, (ws) => arena.attach(ws, id))
    } catch {
      socket.destroy()
    }
  })
  server.on('close', () => {
    clearInterval(timer)
    clearInterval(gc)
    wss.close()
  })
  return { server, arena, wss }
}
if (import.meta.main) {
  const port = Number(process.env.PORT || 4173),
    prod = process.env.NODE_ENV === 'production'
  const origin = prod ? new URL(process.env.PUBLIC_ORIGIN!).origin : 'http://127.0.0.1:' + port
  if (prod && (!origin.startsWith('https:') || !process.env.DATABASE_URL))
    throw Error('Production requires HTTPS and PostgreSQL')
  const verify = prod
    ? academyIdentity(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!)
    : null
  const store = new Store(
    prod
      ? await productionDB(process.env.DATABASE_URL!)
      : await localDB(process.env.QUICK_LOCAL_DB || undefined)
  )
  const { server } = await service(store, origin, verify)
  server.listen(port, process.env.HOST || '127.0.0.1', () =>
    console.log('Quick Play ready at ' + origin)
  )
}
