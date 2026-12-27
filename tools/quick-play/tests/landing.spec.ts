import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { daily, dayNumber } from '../src/rules.ts'
const square = (p: Page, s: string) => p.locator('[data-square="' + s + '"]')
async function open(p: Page) {
  await p.goto('/')
  await expect(p.locator('#presence')).toContainText('online')
  await expect(p.locator('main > section')).toHaveCount(3)
  await expect(p.locator('dialog[open]')).toHaveCount(0)
}
async function clickMove(p: Page, move: string) {
  await square(p, move.slice(0, 2)).click()
  await square(p, move.slice(2, 4)).click()
}
test('real pairing, reload, both colors, checkmate, retained receipts', async ({
  page: a,
  browser,
  baseURL,
}) => {
  const b = await browser.newPage({ baseURL })
  try {
    await open(a)
    await open(b)
    await b.evaluate(() => document.fonts.ready.then(() => true))
    const top = await b.locator('#board').evaluate((e) => e.getBoundingClientRect().top + scrollY)
    await a.locator('#start').click()
    await expect(b.locator('#choices')).toContainText('Join 10+0')
    await expect(b.locator('[data-time="10+0"]')).toContainText('Join Rapid')
    const nextTop = await b.locator('#board').evaluate((e) => e.getBoundingClientRect().top + scrollY)
    expect(Math.abs(nextTop - top)).toBeLessThan(1)
    await b.locator('#choices button').first().click()
    await expect(a.locator('#stop')).toHaveText('Resign')
    const [w, d] = (await a.locator('#matchTitle').innerText()).includes('White') ? [a, b] : [b, a]
    await clickMove(w, 'f2f3')
    await expect(square(d, 'f3')).toHaveAttribute('data-piece', 'wp')
    await d.reload()
    await expect(d.locator('#message')).toHaveText('Your move')
    await expect(square(d, 'f3')).toHaveAttribute('data-piece', 'wp')
    await clickMove(d, 'e7e5')
    await expect(w.locator('#message')).toHaveText('Your move')
    await clickMove(w, 'g2g4')
    await expect(d.locator('#message')).toHaveText('Your move')
    await clickMove(d, 'd8h4')
    await expect(w.locator('#message')).toContainText('You lost')
    await expect(d.locator('#message')).toContainText('You won')
    await expect(d.locator('#reward')).toContainText('1012')
    await expect(w.locator('#invite a')).toHaveText(/13\+/)
    const snap = await d.evaluate(() => JSON.parse(localStorage.getItem('gm.quick.v1.recent')!))
    expect(snap.history[0].moves).toEqual(['f2f3', 'e7e5', 'g2g4', 'd8h4'])
    expect(snap.medals).toContain('Live checkmate')
    await d.reload()
    await d.locator('.secondary').click()
    await expect(d.locator('#recent')).toContainText('You won')
  } finally {
    await b.close()
  }
})
test('each open time control stays in place on phones and closes on cancellation', async ({
  page,
  browser,
  baseURL,
}) => {
  const challenger = await browser.newPage({ baseURL })
  try {
    await page.setViewportSize({ width: 360, height: 800 })
    await open(page)
    await open(challenger)
    await page.evaluate(() => document.fonts.ready.then(() => true))
    const board = page.locator('#board')
    const before = await board.boundingBox()
    for (const clock of ['15+10', '5+3', '10+0']) {
      const choice = '[data-time="' + clock + '"]'
      await challenger.locator(choice).click()
      await expect(page.locator(choice)).toContainText('Join')
      const current = await board.boundingBox()
      expect(current!.y).toBeCloseTo(before!.y, 0)
      expect(current!.y + current!.height).toBeLessThanOrEqual(800)
      await challenger.locator('#stop').click()
      await expect(page.locator(choice)).not.toContainText('Join')
      await expect(page.locator('#choices')).not.toBeVisible()
    }
  } finally {
    await challenger.close()
  }
})
test('clock controls, cancellation and queue fallback use actual Stockfish', async ({ page }) => {
  await open(page)
  for (const clock of ['15+10', '5+3']) {
    await page.locator('[data-time="' + clock + '"]').click()
    await expect(page.locator('#matchTitle')).toContainText(clock)
    await page.locator('#stop').click()
    await expect(page.locator('#clocks')).toBeVisible()
  }
  await page.locator('#start').click()
  await expect(page.locator('#extras button')).toHaveCount(0)
  await page.getByRole('button', { name: /Play Stockfish 19 instead/ }).click({ timeout: 17000 })
  await expect(page.locator('#matchTitle')).toContainText('Practice')
  await clickMove(page, 'e2e4')
  await expect(page.locator('#message')).toHaveText('Your move', { timeout: 10000 })
  await expect(square(page, 'e4')).toHaveAttribute('data-piece', 'wp')
})
test('keyboard, illegal return, pointer drag, and daily medal', async ({ page }) => {
  await open(page)
  await clickMove(page, 'd2d5')
  await expect(square(page, 'd2')).toHaveAttribute('data-piece', 'wp')
  const knight = square(page, 'b1')
  await knight.focus()
  for (const k of ['Enter', 'ArrowUp', 'ArrowUp', 'ArrowRight', 'Enter']) await page.keyboard.press(k)
  await expect(square(page, 'c3')).toHaveAttribute('data-piece', 'wn')
  const from = await square(page, 'g8').boundingBox(),
    to = await square(page, 'f6').boundingBox()
  await page.mouse.move(from!.x + 18, from!.y + 18)
  await page.mouse.down()
  await page.mouse.move(to!.x + 18, to!.y + 18, { steps: 6 })
  await page.mouse.up()
  await expect(square(page, 'f6')).toHaveAttribute('data-piece', 'bn')
  await page.locator('#puzzle').click()
  await page.locator('#hint').click()
  const win = daily(dayNumber())
    .moves({ verbose: true })
    .find((m) => m.san.endsWith('#'))!
  await expect(page.locator('#message')).toContainText(win.from)
  await clickMove(page, win.lan)
  await expect(page.locator('#invite')).toContainText('Daily mate')
  await page.locator('#invite a').click()
  await expect(page).toHaveURL(/join=1/)
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('gm.quick.v1.join')!).guest)
  ).toBeTruthy()
})
test('Stockfish review of a PGN and replay against the engine', async ({ page }) => {
  await open(page)
  await page.locator('.secondary').click()
  await page.locator('#analyze').click()
  await expect(page.locator('#validation')).toContainText('legal PGN')
  await page.locator('#sample').click()
  await page.locator('#analyze').click()
  await expect(page.locator('#message')).toContainText('Stockfish 19 suggests', { timeout: 18000 })
  await page.getByRole('button', { name: 'Show move' }).click()
  await page.getByRole('button', { name: 'Replay this position' }).click()
  await expect(page.locator('#matchTitle')).toContainText('Comeback')
  await page.locator('#stop').click()
  await page.locator('[data-comeback]').click()
  await page.locator('#sample').click()
  await page.locator('#analyze').click()
  await expect(page.locator('#message')).toContainText('You play Black', { timeout: 18000 })
})
test('responsive widths and navigation', async ({ page }) => {
  await open(page)
  for (const width of [320, 352, 360, 375, 390, 430, 768, 820, 871, 900, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const size = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      target: Math.min(
        ...Array.from(document.querySelectorAll('#board button')).flatMap((b) => [
          b.getBoundingClientRect().width,
          b.getBoundingClientRect().height,
        ])
      ),
    }))
    expect(size.width, 'overflow at ' + width).toBeLessThanOrEqual(width)
    expect(size.target, 'target at ' + width).toBeGreaterThanOrEqual(44)
  }
  await page.evaluate(() => document.fonts.ready.then(() => true))
  for (const [width, height] of [
    [360, 800],
    [375, 812],
    [390, 844],
    [393, 852],
    [430, 932],
    [440, 956],
  ]) {
    await page.setViewportSize({ width, height })
    const board = await page.locator('#board').boundingBox()
    expect(board!.y + board!.height, 'board below fold at ' + width).toBeLessThanOrEqual(height)
  }
  await page.setViewportSize({ width: 375, height: 812 })
  await page.locator('#openNav').click()
  await page.locator('#learn summary').click()
  await page.getByRole('link', { name: '30-day plan' }).click()
  await expect(page.locator('#roadmap li')).toHaveCount(6)
  await page.goto('/about/#honors')
  await expect(page.locator('#honors article')).toHaveCount(6)
  await expect(page.locator('#faq details')).toHaveCount(4)
  await page.goto('/programs/')
  await expect(page.locator('#programs article')).toHaveCount(4)
})
test('automated accessibility check on initial and puzzle tabs', async ({ page }) => {
  await open(page)
  for (const mode of ['lobby', 'puzzle']) {
    await page.locator('#' + mode).click()
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(results.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual(
      []
    )
  }
})

test('phone taps, menu dismissal and protected game actions', async ({ browser, baseURL }) => {
  const phone = await browser.newPage({
    baseURL,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 812 },
  })
  try {
    await open(phone)
    await square(phone, 'd2').tap()
    await expect(square(phone, 'd4')).toHaveClass(/dest/)
    await square(phone, 'd4').tap()
    await expect(square(phone, 'd4')).toHaveAttribute('data-piece', 'wp')
    await phone.locator('#openNav').tap()
    await phone.locator('#learn summary').tap()
    await phone.keyboard.press('Escape')
    await expect(phone.locator('#learn')).not.toHaveAttribute('open', '')
    await expect(phone.locator('#mainNav')).not.toBeVisible()
    await expect(phone.locator('#openNav')).toBeFocused()
    await expect(phone.locator('#openNav')).toHaveAttribute('aria-expanded', 'false')
    await phone.locator('#start').tap()
    await expect(phone.locator('#stop')).toHaveText('Cancel')
    await phone.locator('.join').tap()
    await expect(phone.locator('#error')).toContainText(/cancel your search/)
    await expect(phone.locator('#puzzle')).toBeDisabled()
    await phone.locator('#stop').tap()
    await expect(phone.locator('#puzzle')).toBeEnabled()
  } finally {
    await phone.close()
  }
})
test('account view imports a pending guest session and reads the saved game list', async ({ page }) => {
  await open(page)
  await page.locator('#puzzle').click()
  const move = daily(dayNumber())
    .moves({ verbose: true })
    .find((m) => m.san.endsWith('#'))!
  await clickMove(page, move.lan)
  await expect(page.locator('#invite')).toBeVisible()
  const id = await page.evaluate(() => localStorage.getItem('gm.quick.v1.id'))
  const account = '104536d1-1255-4be4-aa40-b6d960f8dad1'
  let sent = 0
  await page.route('**/quick/claim', async (r) => {
    const body = r.request().postDataJSON()
    expect(body).toEqual({ account, guest: id, age13: true })
    expect(r.request().headers().authorization).toBe('Bearer fixture')
    sent++
    await r.fulfill({ json: { claimed: true, guest: id, account } })
  })
  await page.route('**/quick/library', async (r) =>
    r.fulfill({
      json: { sessions: [{ id, ratings: { '10+0': 1000 } }], medals: ['Daily mate'], history: [] },
    })
  )
  await page.locator('#invite a').click()
  await page.waitForURL(/join=1/)
  await page.evaluate(async (account) => {
    Object.defineProperty(window, 'academyLocalProfile', { value: account })
    const placeholder = document.createElement('div')
    document.querySelector('main')!.append(placeholder)
    const url = '/quick/member.js'
    const { attach } = await import(url)
    await attach(
      { account, newlyCreated: true, age13: true, access: async () => 'fixture' },
      placeholder
    )
  }, account)
  await expect(page.locator('#quickMember')).toContainText('saved')
  expect(sent).toBe(1)
  expect(await page.evaluate(() => localStorage.getItem('gm.quick.v1.recent'))).toBeNull()
  await page.getByText('View Quick Play history').click()
  await expect(page.locator('#quickMember')).toContainText('Daily mate')
})
test('drag outside the board returns the piece without making a move', async ({ page }) => {
  await open(page)
  await page.locator('#play').scrollIntoViewIfNeeded()
  const b = await square(page, 'd2').boundingBox()
  const top = (await page.locator('#board').boundingBox())!.y
  await page.mouse.move(b!.x + 20, b!.y + 20)
  await page.mouse.down()
  await page.mouse.move(b!.x + 20, top - 16, { steps: 8 })
  await page.mouse.up()
  await expect(square(page, 'd2')).toHaveAttribute('data-piece', 'wp')
  await expect(page.locator('.dragged')).toHaveCount(0)
  await expect(page.locator('#message')).toHaveText('Warm up · White to move')
})
test('check comeback after resignation', async ({ page: a, browser, baseURL }) => {
  const b = await browser.newPage({ baseURL })
  try {
    await open(a)
    await open(b)
    await a.locator('#start').click()
    await b.locator('#choices button').first().click()
    await expect(a.locator('#stop')).toHaveText('Resign')
    const [w, d] = (await a.locator('#matchTitle').innerText()).includes('White') ? [a, b] : [b, a]
    await clickMove(w, 'e2e4')
    await expect(d.locator('#message')).toHaveText('Your move')
    await clickMove(d, 'e7e5')
    await expect(w.locator('#message')).toHaveText('Your move')
    await w.locator('#stop').click()
    await w.locator('#confirm [value=resign]').click()
    await expect(w.locator('#message')).toContainText('You lost')
    await w.locator('#extras').getByText('Comeback').click()
    await expect(w.locator('#notation')).toHaveValue(/\[Result "0-1"\]/)
    await w.locator('#analyze').click()
    await expect(w.locator('#matchTitle')).toContainText('Comeback', { timeout: 16000 })
  } finally {
    await b.close()
  }
})
test('public links open their guest tools', async ({ page }) => {
  await page.goto('/?quick=review')
  await expect(page.locator('#review[open]')).toBeVisible()
  await page.goto('/?quick=twins')
  await expect(page.locator('dialog[open]')).toContainText('One Piece Apart')
})
test('Quick Play rejoins after channel failure and socket closure without replacing the seat', async ({
  page,
}) => {
  let sessions = 0,
    joins = 0,
    syncs = 0
  const topics = new Set<string>()
  await page.route('**/', async (route) => {
    const response = await route.fetch()
    await route.fulfill({
      response,
      body: (await response.text()).replace(
        '<head>',
        '<head><meta name="gm-quick-service" content="edge337">'
      ),
    })
  })
  await page.route('**/config.js*', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: "export const project=location.origin,publishable='fixture'",
    })
  )
  await page.route('**/functions/v1/academy-quick337', (route) => {
    if (route.request().postDataJSON().op === 'session') {
      sessions++
      return route.fulfill({ json: { id: 'bcce1364-ab49-4fc0-a416-938cb649643f' } })
    }
    syncs++
    return route.fulfill({
      json: { state: { type: 'idle' }, lobby: { type: 'lobby', online: 1, openings: {} } },
    })
  })
  await page.routeWebSocket(/realtime\/v1\/websocket/, (ws) => {
    ws.onMessage((raw) => {
      const { topic, event, ref } = JSON.parse(String(raw))
      if (event !== 'phx_join') return
      topics.add(topic)
      joins++
      if (joins === 1) ws.send(JSON.stringify({ topic, event: 'phx_error', payload: {} }))
      else if (joins === 2) void ws.close()
      else ws.send(JSON.stringify({ topic, event: 'phx_reply', ref, payload: { status: 'ok' } }))
    })
  })
  await open(page)
  await expect.poll(() => joins, { timeout: 9000 }).toBe(3)
  await expect.poll(() => syncs).toBeGreaterThanOrEqual(3)
  expect(sessions).toBe(1)
  expect(topics.size).toBe(1)
})
