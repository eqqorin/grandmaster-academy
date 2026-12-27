import { AuthClient } from '@supabase/auth-js'
// Run only on the server. A public key plus the caller's own token suffice.
export type Verify = (token: string) => Promise<string | null>
export function academyIdentity(project: string, key: string): Verify {
  const url = new URL(project)
  if (url.protocol !== 'https:' || !key) throw Error('Set Supabase HTTPS origin and publishable key')
  const client = new AuthClient({
    url: url.origin + '/auth/v1',
    headers: { apikey: key },
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    fetch: (input, init) =>
      fetch(input, { ...init, redirect: 'error', signal: AbortSignal.timeout(7000) }),
  })
  return async (token) => {
    if (!token) return null
    const {
      data: { user },
      error,
    } = await client.getUser(token)
    if (error || !user || user.is_anonymous || !user.email_confirmed_at) return null
    // Academy's onboarding RPC requires age_13_plus before creating a handle.
    const r = await fetch(url.origin + '/rest/v1/rpc/academy_membership', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(7000),
      headers: { apikey: key, authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: '{}',
    })
    if (!r.ok) return null
    const profile = await r.json()
    return profile?.verified === true && typeof profile.handle === 'string' && profile.handle.trim()
      ? user.id
      : null
  }
}
