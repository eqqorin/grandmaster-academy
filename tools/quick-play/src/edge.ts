import type { Feed, RequestMessage } from './rules.ts'
type Configuration = { project: string; publishable: string }
type EventBatch = {
  lobby?: Feed
  state?: Feed
  progress?: Extract<Feed, { type: 'progress' }>['progress']
  solved?: boolean
}
type Slot = { value: string; until: number }
let volatile: Slot | undefined
const fresh = (): Slot => ({
  value: Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
    v.toString(16).padStart(2, '0')
  ).join(''),
  until: Date.now() + 8 * 86400000,
})
// Keep the random possession proof separate from the public ID and display cache.
// Read and create in one transaction so simultaneous tabs get the same device seat.
async function getProof(replace?: string): Promise<string> {
  try {
    return await new Promise<string>((resolve, reject) => {
      const req = indexedDB.open('gm-quick-seat', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('keys')
      req.onerror = req.onblocked = () => reject(Error('Guest storage unavailable'))
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction('keys', 'readwrite'),
          store = tx.objectStore('keys')
        const r = store.get('current')
        let proof = ''
        r.onsuccess = () => {
          let slot = r.result as Slot | undefined
          if (
            !slot ||
            !Number.isFinite(slot.until) ||
            slot.until <= Date.now() ||
            slot.value === replace ||
            !/^[0-9a-f]{64}$/.test(slot.value)
          ) {
            slot = fresh()
            store.put(slot, 'current')
          }
          proof = slot.value
        }
        tx.oncomplete = () => {
          db.close()
          resolve(proof)
        }
        tx.onabort = () => {
          db.close()
          reject(Error('Guest storage unavailable'))
        }
      }
    })
  } catch {
    if (!volatile || volatile.until < Date.now() || volatile.value === replace) volatile = fresh()
    return volatile.value
  }
}
export const canPersist = () => !volatile
export const hosted = () =>
  typeof document !== 'undefined' &&
  !!document.querySelector('meta[name="gm-quick-service"][content="edge337"]')
let configuration: Promise<Configuration> | undefined
async function config() {
  const file = '/config.js?v=quick337'
  return (configuration ??= import(file)
    .then(({ project, publishable }) => {
      if (project !== 'https://oernkxmknkwxsiibtqbn.supabase.co' && project !== location.origin)
        throw Error('Invalid service origin')
      return { project, publishable }
    })
    .catch((err) => {
      configuration = undefined
      throw err
    }))
}
export async function edgePost<T>(op: string, data: object, bearer?: string): Promise<T> {
  const { project, publishable } = await config()
  const proof = op === 'library' ? undefined : await getProof()
  const request = (value?: string) =>
    fetch(project + '/functions/v1/academy-quick337', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: {
        'content-type': 'application/json',
        apikey: publishable,
        ...(bearer ? { authorization: 'Bearer ' + bearer } : {}),
      },
      body: JSON.stringify({ ...data, op, proof: value }),
    })
  let response = await request(proof)
  if (op === 'session' && response.status === 410 && proof)
    response = await request(await getProof(proof))
  if (!response.ok) throw Error('Quick Play could not verify this request (' + response.status + ').')
  return response.json()
}

// Broadcasts contain no game data. They trigger a fresh read. Critical updates and
// retries go through the authenticated HTTP handler, never a peer message.
export function playLink(
  id: string,
  onFeed: (packet: Feed) => void,
  ready: () => void,
  failed: () => void,
  current?: string
) {
  let closed = false,
    started = false,
    pulling = false,
    dirty = false,
    active = current,
    queued = false,
    confirmed = false
  let timer = 0,
    heartbeat = 0,
    alarm = 0,
    ref = 0,
    last = 0
  let retryTimer = 0,
    deadline = 0,
    retries = 0
  let channel: WebSocket | undefined
  function detach() {
    const ws = channel
    channel = undefined
    confirmed = false
    window.clearInterval(heartbeat)
    window.clearTimeout(deadline)
    if (ws) {
      ws.onclose = ws.onmessage = ws.onerror = ws.onopen = null
      ws.close()
    }
  }
  // Keep HTTP state and the move queue intact. A socket only signals a refresh.
  function reconnect() {
    if (closed || retryTimer) return
    detach()
    schedule(350)
    const delay = Math.min(30000, 750 * 2 ** Math.min(retries++, 6))
    retryTimer = window.setTimeout(
      () => {
        retryTimer = 0
        if (!closed) void broadcast().catch(reconnect)
      },
      delay + Math.floor(Math.random() * 250)
    )
  }
  let chain = Promise.resolve()
  function close() {
    closed = true
    window.clearTimeout(timer)
    window.clearTimeout(alarm)
    window.clearTimeout(retryTimer)
    detach()
    document.removeEventListener('visibilitychange', wake)
  }
  const wake = () => {
    if (!document.hidden) schedule(0)
  }
  const schedule = (delay: number) => {
    window.clearTimeout(timer)
    if (!closed) timer = window.setTimeout(sync, delay)
  }
  function sync() {
    if (closed) return
    if (pulling) {
      dirty = true
      return
    }
    pulling = true
    run({ type: 'sync' }).finally(() => {
      pulling = false
      if (dirty) {
        dirty = false
        schedule(100)
      }
    })
  }
  const broadcast = async () => {
    const { project, publishable } = await config()
    if (closed) return
    const topic = 'realtime:gm-quick-' + id
    const ws = new WebSocket(
      project.replace(/^http/, 'ws') +
        '/realtime/v1/websocket?apikey=' +
        encodeURIComponent(publishable) +
        '&vsn=1.0.0'
    )
    channel = ws
    const currentSocket = () => !closed && channel === ws
    const watch = (ms: number) => {
      window.clearTimeout(deadline)
      deadline = window.setTimeout(() => {
        if (currentSocket()) reconnect()
      }, ms)
    }
    watch(10000)
    const push = (to: string, event: string, payload: object) => {
      if (ws.readyState === WebSocket.OPEN)
        ws.send(JSON.stringify({ topic: to, event, payload, ref: String(++ref) }))
    }
    ws.onopen = () => {
      if (!currentSocket()) return
      push(topic, 'phx_join', {
        config: {
          broadcast: { ack: false, self: false },
          presence: { enabled: false },
          postgres_changes: [],
          private: false,
        },
      })
      heartbeat = window.setInterval(() => push('phoenix', 'heartbeat', {}), 22000)
    }
    ws.onmessage = (e) => {
      if (!currentSocket() || typeof e.data !== 'string' || e.data.length > 4096) return
      try {
        const m = JSON.parse(e.data)
        if (confirmed && m.topic === 'phoenix' && m.event === 'phx_reply' && m.payload?.status === 'ok')
          watch(50000)
        if (m.topic !== topic) return
        if (
          m.event === 'phx_error' ||
          m.event === 'phx_close' ||
          (m.event === 'phx_reply' && m.payload?.status === 'error')
        )
          return reconnect()
        if (m.event === 'phx_reply' && m.payload.status === 'ok') {
          confirmed = true
          watch(50000)
          retries = 0
          wake()
        }
        if (m.event === 'broadcast' && m.payload.event === 'refresh')
          schedule(Math.max(0, 140 - (Date.now() - last)))
      } catch {}
    }
    ws.onerror = ws.onclose = () => {
      if (currentSocket()) reconnect()
    }
  }
  function run(packet: RequestMessage) {
    chain = chain
      .then(async () => {
        if (closed) return
        const force = !started
        const batch = await edgePost<EventBatch>(packet.type, {
          ...packet,
          ...(packet.type === 'solve' ? { rotation: 339 } : {}),
          initial: force,
          current: active,
        })
        if (closed) return
        last = Date.now()
        // An initial idle event may immediately submit a deferred puzzle move.
        started = true
        if (batch.lobby) onFeed(batch.lobby)
        const s = batch.state
        if (!s) throw Error('Missing game state')
        if (s.type === 'game') {
          active = s.game.result ? undefined : s.game.id
          queued = false
          onFeed(s)
          window.clearTimeout(alarm)
          if (active) {
            const side = s.game.moves.length % 2 === 0 ? 'w' : 'b'
            alarm = window.setTimeout(
              sync,
              Math.max(150, s.game.times[side] - (s.now - s.game.since) + 100)
            )
          }
        } else if (s.type === 'queued') {
          if (!queued || packet.type === 'seek') onFeed(s)
          queued = true
          active = undefined
        } else {
          active = undefined
          queued = false
          onFeed(s)
        }
        if (batch.progress) onFeed({ type: 'progress', progress: batch.progress })
        if (batch.solved) onFeed({ type: 'solved' })
        if (force) {
          ready()
          void broadcast().catch(reconnect)
        }
        schedule(
          queued
            ? confirmed
              ? 3000
              : 1100
            : active
              ? confirmed
                ? 6500
                : 1300
              : document.hidden
                ? 35000
                : 15000
        )
      })
      .catch(() => {
        if (!closed) {
          close()
          failed()
        }
      })
    return chain
  }
  document.addEventListener('visibilitychange', wake)
  void run({ type: 'sync' })
  return {
    get readyState() {
      return closed ? WebSocket.CLOSED : started ? WebSocket.OPEN : WebSocket.CONNECTING
    },
    send: (value: string) => {
      void run(JSON.parse(value))
    },
    close,
  }
}
