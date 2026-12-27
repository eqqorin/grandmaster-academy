import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { daily, dayNumber } from '../src/rules.ts'
const origin = 'http://127.0.0.1:4174'
const host = 'https://fixture.supabase.co'
const edge = origin + '/functions/v1/academy-quick337'
const account = '6b400a31-6d32-450d-92d6-57905169ff77'
test.skip(!process.env.ACADEMY_SOURCE || !process.env.ACADEMY_OVERLAY, 'Requires staged host')
async function mockProvider(page: Page) {
  const calls: string[] = []
  let verified = false,
    approved = false
  const user = { id: account, email: 'player@example.invalid', is_anonymous: false }
  const session = {
    user,
    access_token: 'fixture-approved',
    refresh_token: 'fixture-refresh',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  }
  await page.context().route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url())
    if (url.origin === origin) return route.continue()
    if (url.origin !== host) return route.abort()
    const headers = {
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'apikey,authorization,content-type',
      'access-control-allow-methods': 'POST, GET, OPTIONS',
    }
    const json = (data: unknown) => route.fulfill({ json: data, headers })
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    calls.push(url.pathname)
    switch (url.pathname) {
      case '/auth/v1/settings':
        return json({ external: { google: true, apple: false } })
      case '/auth/v1/signup':
        return json({ id: account })
      case '/auth/v1/authorize':
        if (
          url.searchParams.get('provider') !== 'google' ||
          url.searchParams.get('redirect_to') !== origin + '/'
        )
          return route.abort()
        return route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<a href="' + origin + '/?code=fixture-return">Return from fixture</a>',
        })
      case '/auth/v1/token':
        verified = true
        return json(session)
      case '/auth/v1/user':
        return json(user)
      case '/rest/v1/rpc/academy_membership':
        return json({ verified, handle: approved ? 'SamplePlayer' : null })
      case '/rest/v1/rpc/academy_first_profile': {
        const payload = req.postDataJSON()
        approved = verified && payload.age_13_plus === true && payload.player_name === 'SamplePlayer'
        return json(approved)
      }
      default:
        return route.fulfill({ status: 503, headers, json: { message: 'Outside the test scope' } })
    }
  })
  return { calls, approved: () => approved }
}
test.describe('release 335 guest handoff', () => {
  test.use({ serviceWorkers: 'block' })
  for (const path of ['email', 'google'])
    test(path + ' callback through profile setup and real local import', async ({ page }) => {
      const provider = await mockProvider(page)
      let claims = 0,
        early = false
      page.on('request', (req) => {
        if (req.url() === edge && req.postDataJSON()?.op === 'claim') {
          claims++
          if (!provider.approved()) early = true
        }
      })
      await page.goto(origin)
      await expect(page.locator('#presence')).toHaveText(/online/)
      await page.locator('#puzzle').click()
      const win = daily(dayNumber())
        .moves({ verbose: true })
        .find((m) => m.san.endsWith('#'))!
      for (const cell of [win.from, win.to]) await page.locator('[data-square="' + cell + '"]').click()
      await expect(page.locator('#reward')).toContainText('Daily mate')
      const guest = await page.evaluate(() => localStorage.getItem('gm.quick.v1.id'))
      await page.locator('#invite a').click()
      await page.locator('#years131').fill('13', { timeout: 8000 })
      await page.locator('#ageGate131 button').click()
      if (path === 'email') {
        await page.locator('#email').fill('player@example.invalid')
        await page.locator('#playerPassword').fill('synthetic-test-form')
        await page.locator('#registerPlayer').click()
        await expect(page.locator('#cloudInfo')).toContainText('Open the confirmation email')
        expect(claims).toBe(0)
        await page.goto(origin + '/?code=fixture-return')
      } else {
        await page.locator('#google').click({ timeout: 7000 })
        await page.getByRole('link', { name: 'Return from fixture' }).click({ timeout: 7000 })
      }
      await expect(page.locator('#profile81')).toBeVisible({ timeout: 12000 })
      expect(claims).toBe(0)
      await page.locator('#name81').fill('SamplePlayer')
      await page.locator('#profile81 input[value="800"]').check()
      await page.locator('#profile81 input[name=age13]').check()
      const claim = page.waitForResponse(
        (r) => r.url() === edge && r.request().postDataJSON()?.op === 'claim',
        { timeout: 9000 }
      )
      await page.locator('#profile81 [type=submit]').click()
      const result = await claim
      expect(result.status()).toBe(200)
      expect(await result.json()).toEqual({ guest, account, claimed: true })
      expect(early).toBe(false)
      expect(claims).toBe(1)
      expect(provider.calls).toContain('/auth/v1/token')
      expect(provider.calls).toContain('/rest/v1/rpc/academy_first_profile')
      expect(provider.calls).toContain(path === 'google' ? '/auth/v1/authorize' : '/auth/v1/signup')
      await expect.poll(() => page.evaluate(() => localStorage.getItem('gm.quick.v1.id'))).toBeNull()
      const library = await page.request.post(edge, {
        headers: { origin, authorization: 'Bearer fixture-approved' },
        data: { account, op: 'library' },
      })
      const saved = await library.json()
      expect(saved.sessions.filter((s: { id: string }) => s.id === guest)).toHaveLength(1)
      expect(saved.medals).toEqual(['Daily mate'])
    })
  test('closing email confirmation returns to the simplified home', async ({ page }) => {
    await mockProvider(page)
    await page.goto(origin + '/?join=1')
    await page.locator('#years131').fill('13', { timeout: 9000 })
    await page.locator('#ageGate131 button').click()
    await page.locator('#email').fill('player@example.invalid')
    await page.locator('#playerPassword').fill('synthetic-test-form')
    await page.locator('#registerPlayer').click()
    await expect(page.locator('#cloudInfo')).toContainText('Open the confirmation email')
    await page.locator('#dismissAccount90').click()
    await expect(page.locator('#start')).toBeVisible()
  })
})
test('actual staged service worker controls the public root and restores it offline', async ({
  page,
  context,
}) => {
  await page.goto(origin)
  await expect(page.locator('#presence')).toHaveText(/online/)
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 12000 })
    .toBe('activated')
  const assets = await page.evaluate(async () => {
    const cache = (await caches.keys()).find((k) => k.startsWith('gm-academy:') && k.endsWith(':337'))
    if (!cache) return []
    return (await (await caches.open(cache)).keys()).map((req) => new URL(req.url).pathname)
  })
  for (const name of [
    '/index.html',
    '/academy-shell.html',
    '/quick/dispatch.js',
    '/quick/home.js',
    '/quick/site.css',
    '/quick/member.js',
  ])
    expect(assets).toContain(name)
  for (const name of [
    '/quick/session',
    '/quick/library',
    '/quick/claim',
    '/quick/live',
    '/functions/v1/academy-quick337',
  ])
    expect(assets).not.toContain(name)
  await context.setOffline(true)
  try {
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('#board button')).toHaveCount(64)
    await page.locator('#puzzle').click()
    await expect(page.locator('#matchTitle')).toContainText('Mate in one')
  } finally {
    await context.setOffline(false)
  }
  await page.reload()
  await expect(page.locator('#presence')).toHaveText(/online/)
})

test('release 335 worker upgrade, failed origin response and rollback', async ({ page, context }) => {
  await context.route('https://**/*', (r) => r.abort())
  const mode = async (phase: string) => {
    const r = await page.request.post(origin + '/__fixture?phase=' + phase, {
      headers: { 'x-quick-fixture': 'test' },
    })
    expect(r.status()).toBe(204)
  }
  const version = async (ver: string) => {
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 12000 })
      .toBe('activated')
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const names = await caches.keys()
            return names.filter((x) => /gm-academy:.*:(335|337)/.test(x)).map((x) => x.split(':').at(-1))
          }),
        { timeout: 15000 }
      )
      .toEqual([ver])
  }
  const update = async () => {
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready
      await reg.update()
    })
  }
  try {
    await mode('original')
    await page.goto(origin)
    await expect(page.locator('#landing86')).toBeVisible()
    await version('335')
    await mode('quick')
    await update()
    await version('337')
    await page.reload()
    await expect(page.locator('#presence')).toContainText('online')
    await expect(page.locator('main > section')).toHaveCount(3)
    await mode('unavailable')
    expect((await page.request.get(origin)).status()).toBe(503)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator('#board button')).toHaveCount(64)
    await page.locator('#puzzle').click()
    await expect(page.locator('#matchTitle')).toContainText('Mate in one')
    await mode('original')
    await update()
    await version('335')
    await page.reload()
    await expect(page.locator('#landing86')).toBeVisible()
    await expect(page.locator('#start')).toHaveCount(0)
  } finally {
    await mode('quick')
  }
})

test('full page load from cached assets after the origin drops TCP connections', async ({ page }) => {
  const mode = async (phase: string) => {
    const r = await page.request.post(origin + '/__fixture?phase=' + phase, {
      headers: { 'x-quick-fixture': 'test' },
    })
    expect(r.status()).toBe(204)
  }
  await page.goto(origin)
  await expect(page.locator('#presence')).toHaveText(/online/)
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 12000 })
    .toBe('activated')
  const before = await page.evaluate(() => performance.timeOrigin)
  try {
    await mode('lost')
    await expect(page.request.get(origin, { timeout: 4000 })).rejects.toThrow()
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 11000 })
    expect(await page.evaluate(() => performance.timeOrigin)).toBeGreaterThan(before)
    await expect(page.locator('#board button')).toHaveCount(64)
    await page.locator('#puzzle').click()
    await expect(page.locator('#matchTitle')).toContainText('Mate in one')
    const mate = daily(dayNumber())
      .moves({ verbose: true })
      .find((m) => m.san.endsWith('#'))!
    for (const sq of [mate.from, mate.to]) await page.locator('[data-square="' + sq + '"]').click()
    await expect(page.locator('#message')).toContainText('Checkmate!')
    await expect(page.locator('#reward')).not.toBeVisible()
  } finally {
    await mode('quick')
  }
  await expect(page.locator('#presence')).toContainText('online', { timeout: 20000 })
  await expect(page.locator('#reward')).toContainText('Daily mate medal earned.')
  await expect(page.locator('#reward')).toBeVisible()
  await expect(page.locator('#error')).not.toBeVisible()
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('gm.quick.v1.recent')!).medals)
  ).toEqual(['Daily mate'])
})
