import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const sizes = [[320,568],[350,640],[360,740],[375,667],[390,844],[430,932],
  [560,320],[667,375],[844,390],[915,412],[768,1024],[871,700],[1024,768],[1366,768],[1920,1080]]
const failures = []
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ serviceWorkers: 'block', hasTouch: true })
    page.on('pageerror', e => failures.push(e.message))
    await page.routeWebSocket(/.*/, () => {})
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
      if (url.origin === 'https://layout.invalid' &&
          /^(index\.html|profile-storage\.js|quick\/[\w.-]+)$/.test(path) && existsSync(path))
        return route.fulfill({ path })
      return route.abort()
    })
    await page.goto('https://layout.invalid/')
    await page.locator('#board button').first().waitFor()
    await page.evaluate(() => document.fonts.ready)
    // The warm-up position has a knight on f3 that can capture on e5.
    await page.locator('#board [data-square="f3"]').tap()
    assert.ok(await page.locator('#board .dest[data-piece=""]').count())
    assert.ok(await page.locator('#board .dest:not([data-piece=""])').count())
    for (const [width,height] of sizes) {
      await page.setViewportSize({width,height})
      const offsets = await page.locator('#board .dest').evaluateAll(tiles=>tiles.map(tile=>{
        const style=getComputedStyle(tile.querySelector('span'),'::before')
        const t=new DOMMatrix(style.transform), r=tile.getBoundingClientRect()
        return Math.max(Math.abs(parseFloat(style.left)+t.e+parseFloat(style.width)/2-r.width/2),
          Math.abs(parseFloat(style.top)+t.f+parseFloat(style.height)/2-r.height/2))
      }))
      assert.ok(offsets.length && offsets.every(d=>d<=1),engine.name()+' '+width+' marker offsets '+offsets)
    }
    await page.locator('#reset').click()
    for (const tab of ['lobby','puzzle']) {
      await page.locator('#'+tab).click()
      assert.equal(await page.locator('#'+tab).getAttribute('aria-selected'), 'true')
      for (const [width,height] of sizes) {
        await page.setViewportSize({width,height})
        for (const gutter of [0,15]) {
          const errors = await page.evaluate(g => {
            document.body.style.marginRight = g+'px'
            const max = document.documentElement.clientWidth - g
            const issues = []
            const board = document.querySelector('#board').getBoundingClientRect()
            const squares = document.querySelectorAll('#board button')
            if (squares.length !== 64 || Math.abs(board.width-board.height)>1 ||
                board.height > innerHeight+1 || board.width < 250) issues.push('board '+board.width+'x'+board.height)
            if (document.documentElement.scrollWidth > innerWidth) issues.push('overflow')
            for (const el of document.querySelectorAll('#board button, #start, .tabs button, .controls button, header a, header button')) {
              const r = el.getBoundingClientRect()
              if (!r.width) continue
              if (r.left < -1 || r.right > max+1 || el.scrollWidth>el.clientWidth+2)
                issues.push(el.id || el.dataset.square || el.innerText.slice(0,15))
            }
            return issues
          },gutter)
          if (errors.length) failures.push([engine.name(),tab,width,gutter,errors.join(',')].join(' '))
        }
      }
    }
    await page.getByRole('button',{ name:'Review a Game',exact:true }).click()
    await page.locator('#sample').click()
    assert.ok(await page.locator('dialog textarea').inputValue())
    await page.locator('#closeReview').click()
    const rack = await browser.newPage()
    await rack.setContent(`<body class="gm-member-home"><div id="home">
      <div id="dashboard62"><div class="playStage184">
        <div class="clockRack269" style="width:450px">
          <div id="times232"></div><button id="expand232">All times</button>
        </div>
      </div></div></div></body>`)
    await rack.addStyleTag({ path: 'workspace269.css' })
    const clocks = readFileSync('clocks.js','utf8').split('export function setupClocks')[0]
      .replace('export { groups as clockGroups };', 'const clockGroups = groups;')
      .replaceAll('export function', 'function')
    const dashboard = readFileSync('dashboard.js','utf8')
    const render = dashboard.slice(dashboard.indexOf('const presets = []'), dashboard.indexOf('function setClock('))
    await rack.addScriptTag({content: clocks + '\nconst times = el("times232"), expand = el("expand232");\n' + render})
    for (const width of [1440,1024]) {
      await rack.setViewportSize({width,height:900})
      const buttons = rack.locator('#times232 button:visible')
      assert.equal(await buttons.count(),9)
      await rack.click('#expand232')
      assert.equal(await buttons.count(),25)
      await rack.click('#expand232')
    }
    console.log(engine.name(), sizes.length*4, 'layouts checked')
  } finally { await browser.close() }
}
assert.deepEqual(failures, [])
