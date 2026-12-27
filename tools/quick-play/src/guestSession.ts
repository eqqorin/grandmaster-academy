import { hosted, edgePost, canPersist } from './edge.ts'
import type { Progress, Match } from './rules.ts'
const ID = 'gm.quick.v1.id',
  SNAP = 'gm.quick.v1.recent',
  LINK = 'gm.quick.v1.join'
type StorageAPI = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type Pending = { guest: string; until: number; account?: string }
export interface Member {
  account: string
  /** Must be supplied by the verified Academy profile completion code. */
  age13: boolean
  newlyCreated: boolean
  explicitImport?: boolean
  access: () => Promise<string | null | undefined>
}
export type Library = { sessions: Omit<Progress, 'history'>[]; history: Match[]; medals: string[] }
export function deviceStorage() {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}
const uuid = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)
export class GuestSession {
  private storage?: StorageAPI
  private request: typeof fetch
  private memory = new Map<string, string>()
  private current?: Progress
  private guest?: string
  private inflight?: Promise<boolean>
  persistent = true
  constructor(
    storage: StorageAPI | undefined = deviceStorage(),
    request: typeof fetch = globalThis.fetch.bind(globalThis)
  ) {
    this.storage = storage
    this.request = request
    this.persistent = !!storage
  }
  private read(key: string) {
    try {
      if (this.storage) return this.storage.getItem(key) ?? undefined
    } catch {
      this.persistent = false
    }
    return this.memory.get(key)
  }
  private write(key: string, value?: string) {
    if (value === undefined) this.memory.delete(key)
    else this.memory.set(key, value)
    try {
      if (value === undefined) this.storage?.removeItem(key)
      else this.storage?.setItem(key, value)
    } catch {
      this.persistent = false
      this.storage = undefined
    }
  }
  private pending(): Pending | undefined {
    try {
      const p = JSON.parse(this.read(LINK) || 'null')
      if (
        uuid(p?.guest) &&
        p.guest === this.read(ID) &&
        Number.isFinite(p.until) &&
        p.until > Date.now() &&
        (!p.account || uuid(p.account))
      )
        return p
    } catch {
      /* Ignore invalid cache entries. */
    }
  }
  private async post<T>(path: string, body: object, token?: string): Promise<T> {
    if (hosted()) {
      const value = await edgePost<T>(path, body, token)
      if (!canPersist()) this.persistent = false
      return value
    }
    const res = await this.request('/quick/' + path, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(13000),
    })
    if (!res.ok) throw Error('Quick Play could not confirm this request (' + res.status + ').')
    return res.json()
  }
  async open() {
    const acquire = async () => {
      const { id } = await this.post<{ id: string }>('session', {})
      if (!uuid(id)) throw Error('Invalid Quick Play session')
      if (this.read(ID) !== id) {
        this.write(SNAP)
        this.write(LINK)
        this.current = undefined
      }
      this.guest = id
      this.write(ID, id)
      return id
    }
    return globalThis.navigator?.locks ? navigator.locks.request('gm.quick.session', acquire) : acquire()
  }
  /** Accept only messages sent to the current live seat. Local data is a display cache. */
  record(progress: Progress) {
    if (progress.id !== this.guest || this.read(ID) !== progress.id) return
    this.current = progress
    this.write(
      SNAP,
      JSON.stringify({
        ...progress,
        history: progress.history.slice(0, 30),
        expires: Date.now() + 7 * 86400000,
      })
    )
  }
  get sessionId() {
    const id = this.guest ?? this.read(ID)
    return uuid(id) ? id : undefined
  }
  get progress() {
    return this.current
  }
  cached(): Progress | undefined {
    try {
      const p = JSON.parse(this.read(SNAP) || 'null')
      if (
        uuid(p?.id) &&
        p.id === this.read(ID) &&
        p.expires > Date.now() &&
        Array.isArray(p.history) &&
        Array.isArray(p.medals) &&
        p.ratings
      )
        return p
      if (p?.expires <= Date.now()) this.write(SNAP)
    } catch {
      /* Never submit cache contents as results. */
    }
  }
  /** Called by the Join link, never on a passive visit or an unrelated sign-in. */
  prepareSignup() {
    const id = this.guest ?? this.read(ID)
    if (!uuid(id) || id !== this.read(ID)) return false
    if (this.pending()?.account) return false
    this.write(LINK, JSON.stringify({ guest: id, until: Date.now() + 3600000 }))
    return this.persistent
  }
  canMerge(member: Member) {
    const intent = this.pending()
    return !!(
      member.age13 &&
      uuid(member.account) &&
      intent &&
      (intent.account
        ? intent.account === member.account
        : member.newlyCreated || member.explicitImport === true)
    )
  }
  /** Retry only for the bound account. The HTTP-only cookie supplies a separate ownership proof. */
  async merge(member: Member) {
    if (!this.canMerge(member)) return false
    if (this.inflight) return this.inflight
    const { guest } = this.pending()!
    const account = member.account
    this.write(LINK, JSON.stringify({ guest, account, until: Date.now() + 86400000 }))
    this.inflight = (async () => {
      const token = await member.access()
      if (!token || this.pending()?.account !== account)
        throw Error('Confirm the account before saving.')
      const ack = await this.post<{ guest: string; account: string; claimed: boolean }>(
        'claim',
        { guest, account, age13: true },
        token
      )
      if (!ack.claimed || ack.guest !== guest || ack.account !== account)
        throw Error('Quick Play did not confirm the transfer.')
      if (this.read(ID) === guest) {
        this.write(LINK)
        this.write(SNAP)
        this.write(ID)
        this.guest = undefined
        this.current = undefined
      }
      return true
    })()
    try {
      return await this.inflight
    } finally {
      this.inflight = undefined
    }
  }
  async library(member: Member, offset = 0) {
    if (!member.age13 || !uuid(member.account)) throw Error('Complete your profile first.')
    const token = await member.access()
    if (!token) throw Error('Sign in first.')
    return this.post<Library>('library', { account: member.account, offset }, token)
  }
}
