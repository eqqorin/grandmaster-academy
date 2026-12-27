import { offline } from './offline';
import { test as base, expect, type Page, type Locator } from 'playwright/test';
export { expect };
export const prod = 'https://gmacademy.app';
const productionRef = 'oernkxmknkwxsiibtqbn';
export function staging() {
  const root = new URL(process.env.QA_SITE || 'https://invalid.invalid');
  const ref = process.env.QA_REF || '';
  if (process.env.QA_WRITES !== 'isolated-fixtures' || root.protocol !== 'https:' ||
      !/^[a-z0-9]{20}$/.test(ref) || ref === productionRef ||
      /^(www\.)?gmacademy\.app$/.test(root.hostname) || root.hostname === 'invalid.invalid' ||
      root.href !== root.origin + '/') throw Error('Set QA_SITE, QA_REF and QA_WRITES for isolated staging only');
  return { origin: root.origin, api: 'https://' + ref + '.supabase.co' };
}
export const test = base.extend<{ guard: void }>({
  guard: [async ({ context, page }, use, info) => {
    const stage = info.title.includes('@stage');
    if (stage && process.env.QA_SOURCE) throw Error('Unset QA_SOURCE for staging runs');
    const { origin, api } = stage ? staging() : { origin: prod, api: '' };
    const crossed: string[] = [];
    await context.route('**/*', async route => {
      const req = route.request(), u = new URL(req.url());
      if (!stage && process.env.QA_SOURCE) return offline(route,origin,process.env.QA_SOURCE);
      if (u.origin === origin && ['GET','HEAD'].includes(req.method())) return route.continue();
      if (stage && u.origin === api) return route.continue();
      if (stage && (u.hostname === new URL(prod).hostname || u.hostname.endsWith('.supabase.co')))
        crossed.push(u.hostname);
      return route.abort('blockedbyclient');
    });
    await context.routeWebSocket(/.*/, ws => {
      const u = new URL(ws.url());
      if (stage && u.protocol === 'wss:' && 'https://' + u.host === api) ws.connectToServer();
      else void ws.close();
    });
    const crashes: string[] = [];
    page.on('crash', () => crashes.push('renderer crash'));
    await use();
    expect(crashes).toEqual([]);
    expect(crossed, 'Unexpected live or unapproved backend').toEqual([]);
  }, { auto: true }]
});

export async function home(page: Page, url = prod) {
  const response = await page.goto(url + '/', {waitUntil: 'domcontentloaded'});
  expect(response?.ok(), 'Homepage response').toBe(true);
  await expect(page.locator('#mateBoard[data-ground233]')).toBeVisible();
  await expect(page.locator('#mateBoard [data-at] button')).toHaveCount(64);
  await expect(page.locator('#gm-board [data-square]')).toHaveCount(64);
  await expect(page.locator('#mateStatus')).not.toContainText(/Loading/i);
}
export async function press(target: Locator, touch: boolean) {
  if (touch) await target.tap(); else await target.click();
}
export const hero = (page: Page, square: string) =>
  page.locator(`#mateBoard [data-at="${square}"] button`);
export const practice = (page: Page, square: string) =>
  page.locator(`#gm-board [data-square="${square}"]`);
export async function solve(page: Page, touch: boolean, drag = false) {
  const from = hero(page,'h5'), to = hero(page,'f7');
  await expect(from).toHaveAttribute('aria-label',/h5 white queen/i);
  await expect(to).toHaveAttribute('aria-label',/f7 black pawn/i);
  if (!drag) {
    await press(from,touch);
    await press(to,touch);
  } else {
    await page.locator('#mateBoard').scrollIntoViewIfNeeded();
    await expect(from).toBeInViewport({ratio:0.98});
    await expect(to).toBeInViewport({ratio:0.98});
    const points = await Promise.all([from,to].map(async l => {
      const r = await l.boundingBox();
      if (!r) throw Error('Square unavailable');
      return { x:r.x+r.width/2, y:r.y+r.height/2 };
    }));
    const [a,b] = points;
    const y = await page.evaluate(()=>scrollY);
    if (touch) {
      // Chromium trusted input only. WebKit uses locator.tap and a separate device test.
      const cdp = await page.context().newCDPSession(page);
      try {
        for (let i=0;i<=10;i++) {
          const f=i/10, x=a.x+f*(b.x-a.x), y=a.y+f*(b.y-a.y);
          await cdp.send('Input.dispatchTouchEvent', {type:i?'touchMove':'touchStart',
            touchPoints:[{x,y,id:1,radiusX:5,radiusY:5}]});
          await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>r())));
        }
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      } finally { await cdp.detach(); }
    } else {
      await page.mouse.move(a.x,a.y);
      await page.mouse.down();
      try { await page.mouse.move(b.x,b.y,{steps:12}); } finally { await page.mouse.up(); }
    }
    expect(Math.abs((await page.evaluate(()=>scrollY))-y),'Scroll during drag').toBeLessThanOrEqual(2);
  }
  await expect(page.locator('#mateStatus')).toContainText('Qxf7#');
  await expect(to).toHaveAttribute('aria-label',/f7 white queen/i);
  await expect(from).toHaveAttribute('aria-label',/h5 empty/i);
  await expect(page.locator('#inline240 .mateInvite291')).toHaveCount(1);
  await expect(page.locator('#inline240 .save323')).toBeDisabled();
}
