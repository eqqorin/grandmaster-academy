import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
test.skip(!process.env.ACADEMY_SOURCE || !process.env.ACADEMY_OVERLAY, 'Requires staged host')
test('two guests play across the staged Edge transport, resume after reload and receive the same result', async ({
  browser,
  page: a,
}) => {
  const b = await browser.newPage()
  const origin = 'http://127.0.0.1:4174'
  const move = async (p: Page, txt: string) => {
    await expect(p.locator('#message')).toContainText('Your move', { timeout: 8000 })
    for (const sq of [txt.slice(0, 2), txt.slice(2)])
      await p.locator('[data-square="' + sq + '"]').click()
  }
  try {
    await Promise.all([a.goto(origin), b.goto(origin)])
    await expect(a.locator('#presence')).toContainText('online')
    await expect(b.locator('#presence')).toContainText('online')
    await a.locator('#start').click()
    await expect(a.locator('#stop')).toHaveText('Cancel')
    await b.locator('[data-time="10+0"]').click()
    await expect(a.locator('#stop')).toHaveText('Resign', { timeout: 8000 })
    const [w, d] = (await a.locator('#matchTitle').innerText()).includes('White') ? [a, b] : [b, a]
    await move(w, 'f2f3')
    await expect(d.locator('[data-square=f3]')).toHaveAttribute('data-piece', 'wp')
    const before = await d.evaluate(() => localStorage.getItem('gm.quick.v1.id'))
    await d.reload()
    await expect(d.locator('#stop')).toHaveText('Resign')
    expect(await d.evaluate(() => localStorage.getItem('gm.quick.v1.id'))).toEqual(before)
    await move(d, 'e7e5')
    await move(w, 'g2g4')
    await move(d, 'd8h4')
    await expect(d.locator('#reward')).toContainText('1012')
    await expect(w.locator('#reward')).toContainText('988')
    await expect(w.locator('#message')).toContainText('You lost')
    const receipt = await w.evaluate(() => JSON.parse(localStorage.getItem('gm.quick.v1.recent')!))
    expect(receipt.total).toBe(1)
    expect(receipt.history[0].moves).toEqual(['f2f3', 'e7e5', 'g2g4', 'd8h4'])
  } finally {
    await b.close()
  }
})
