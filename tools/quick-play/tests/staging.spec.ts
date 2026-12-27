import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { randomUUID } from 'node:crypto'
const original = process.env.ACADEMY_SOURCE,
  overlay = process.env.ACADEMY_OVERLAY
const mime: Record<string, string> = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
}
test.use({ serviceWorkers: 'block' })
test.describe('staged Academy adapter', () => {
  test.skip(!original || !overlay, 'Supply ACADEMY_SOURCE and ACADEMY_OVERLAY for the pinned host tests')
  for (const age of [12, 13])
    test('actual age screen with synthetic age ' + age, async ({ page }) => {
      const origin = 'https://academy.test'
      const id = randomUUID()
      await page.route('**/*', async (r) => {
        const url = new URL(r.request().url())
        if (url.origin !== origin) return r.abort()
        const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
        if (path === 'config.js')
          return r.fulfill({
            contentType: 'text/javascript',
            body:
              'export const project="' +
              (url.searchParams.get('v') === 'quick337' ? origin : 'https://example.supabase.co') +
              '",publishable="sb_publishable_test"',
          })
        if (path === 'functions/v1/academy-quick337') {
          const { op } = r.request().postDataJSON()
          if (op === 'session') return r.fulfill({ json: { id } })
          if (op === 'sync')
            return r.fulfill({
              json: { lobby: { type: 'lobby', online: 1, openings: {} }, state: { type: 'idle' } },
            })
          return r.abort()
        }
        const bytes = await readFile(join(overlay!, path)).catch(() =>
          readFile(join(original!, path)).catch(() => null)
        )
        if (!bytes) return r.fulfill({ status: 404 })
        return r.fulfill({ body: bytes, contentType: mime[extname(path)] || 'application/octet-stream' })
      })
      await page.routeWebSocket('**/*', (ws) =>
        ws.send(JSON.stringify({ type: 'lobby', online: 1, openings: {} }))
      )
      await page.goto(origin)
      await expect(page.locator('#presence')).toHaveText(/online/)
      await page.locator('header .join').click()
      await expect(page.locator('#years131')).toBeVisible({ timeout: 10000 })
      await expect(page.locator('#email')).not.toBeVisible()
      await page.locator('#years131').fill(String(age))
      await page.locator('#ageGate131 button').click()
      if (age < 13) {
        await expect(page.locator('#publicGames131')).toBeVisible()
        await expect(page.locator('#email')).not.toBeVisible()
      } else await expect(page.locator('#email')).toBeVisible()
      await page.locator('#dismissAccount90').click()
      await expect(page.locator('#start')).toBeVisible()
      await expect(page).toHaveURL(origin + '/')
    })
})
