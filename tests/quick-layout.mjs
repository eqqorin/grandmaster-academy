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
    assert.equal(await page.locator('#board [data-square="f3"]').getAttribute('data-piece'),'wn')
    await page.locator('#board [data-square="f3"]').press('Enter')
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
    for(const [width,height] of [[390,844],[1440,900]]){
      await page.setViewportSize({width,height})
      await page.evaluate(()=>{
        window.events346=[]
        for(const name of ['pointerdown','pointerup','pointercancel','click']){
          document.addEventListener(name,e=>window.events346.push([name,e.detail,e.target.dataset.square,e.clientX,e.clientY]),{capture:true,once:true})
        }
      })
      const square=page.locator('#board [data-square="d2"]')
      if(width===390)await square.tap()
      else await square.click()
      const selected=await page.evaluate(()=>({
        events:window.events346,selection:document.querySelector('#board .selected')?.dataset.square,
        moves:Array.from(document.querySelectorAll('#board .dest'),n=>n.dataset.square),
        note:document.querySelector('#announcement').textContent
      }))
      console.log(engine.name(),width,JSON.stringify(selected))
      assert.ok(selected.moves.includes("d4"))
      await page.locator('#reset').click()
    }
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
    const club = await browser.newPage({hasTouch:true})
    club.setDefaultTimeout(4000)
    await club.setContent('<meta name="viewport" content="width=device-width"><div id="home"><span id="presence124">4 online · 1 live game</span></div>')
    await club.addStyleTag({path:'club346.css'})
    await club.addScriptTag({content:readFileSync('club346.js','utf8').replace('export function','function')})
    await club.evaluate(()=>{
      window.calls=[]
      window.rows=[{handle:'Guest',seconds:180,inc:2,rated:true,until:Date.now()+60000},
        {handle:'Expired',seconds:600,inc:0,until:0},{handle:'Self',seconds:600,inc:0,until:Date.now()+60000}]
      window.visibleSearches85=()=>rows
      window.lobby85={openNotification:id=>calls.push(id)}
      window.showClub=()=>openClub({el:id=>document.getElementById(id),
        state:()=>({named:true,player:'Self',clock:600,increment:5}),
        quickStart:(...args)=>calls.push(args),pool:()=> 'Blitz',formatClock:(s,i)=>s/60+'+'+i,
        rpc:async(name,{task,recipient})=>task==='desk'?{available:['Opponent']}:{id:recipient}})
    })
    for(const [width,height] of [[320,568],[390,844],[844,390],[1440,900]]){
      await club.setViewportSize({width,height})
      await club.evaluate(()=>showClub())
      const dialog=club.locator('#club346')
      assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().height<=innerHeight))
      assert.equal(await dialog.locator('[data-pools] button').count(),1)
      assert.equal(await dialog.locator('[data-count]').textContent(),'4 online · 1 live game')
      const target={320:'[data-fast] button:first-child',390:'[data-people] button',844:'[data-link]',1440:'[data-pools] button'}[width]
      await dialog.locator(target).tap()
      await dialog.waitFor({state:'detached'})
    }
    assert.deepEqual(await club.evaluate(()=>calls),[[180,false,2,false],'Opponent',[600,true,5,false],[180,false,2,true]])
    await club.evaluate(()=>showClub())
    await club.evaluate(()=>{rows=[]})
    await club.locator('[data-pools] button').click()
    assert.equal(await club.evaluate(()=>calls.length),4)
    assert.match(await club.locator('[role=status]').innerText(),/ended/)
    await club.close()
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
