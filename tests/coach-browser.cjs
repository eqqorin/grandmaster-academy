const assert = require('node:assert/strict');
const {chromium} = require(require.resolve('playwright', {paths:[__dirname+'/../tools/quick-play', __dirname]}));
const fixture = '1K6/1P2k3/7p/8/8/8/r7/3R4 w - - 0 1';
(async()=>{
  const {serve}=await import('../tools/serve-engine.mjs');
  const {server,url}=await serve();
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
      args:['--disable-dev-shm-usage','--no-sandbox']});
    for (const width of [390,1280]) {
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},
        hasTouch:width===390,serviceWorkers:'block'});
      page.setDefaultTimeout(45000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const context=page.context();
      await context.route('**/*',route=>{
        const u=route.request().url();
        if (u.startsWith(new URL(url).origin)) return route.continue();
        if (u.includes('syzygy-probe')) return route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},
          json:{fen:fixture,category:'win',dtz:5,moves:[{uci:'d1h1',category:'loss',dtz:-4}]}});
        return route.abort();
      });
      await page.goto(new URL('/',url).href,{waitUntil:'domcontentloaded',timeout:90000});
      await page.locator('#coach7-open').click();
      await page.waitForSelector('dialog.coach7[open]');
      assert.equal(await page.locator('[data-coach]').count(),0);
      assert.ok(await page.locator('dialog.coach7').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      assert.match(await page.locator('dialog.coach7').innerText(), /Crownforge/);
      if (process.env.COACH_SHOTS) await page.screenshot({path:process.env.COACH_SHOTS+'/roster'+width+'.png'});
      await page.locator('[data-start]').click();
      const square=key=>page.locator('.squares7 [data-square="'+key+'"]');
      for (const key of ['e2','e4']) await (width===390?square(key).tap():square(key).click());
      await page.waitForFunction(()=>document.querySelector('[data-log]').textContent.split(/\s+/).length===2 &&
        document.querySelector('[data-turn]').textContent.includes('Your move'),null,{timeout:30000});
      assert.equal(await square('e4').getAttribute('data-piece'),'wp');
      if (process.env.COACH_SHOTS) await page.screenshot({path:process.env.COACH_SHOTS+'/game'+width+'.png'});
      await page.locator('[data-resign]').click();
      assert.match(await page.locator('[data-turn]').textContent(),/lost/);
      await page.locator('[data-exit]').click();
      await page.locator('.coach7 select').selectOption('b');
      await page.locator('[data-start]').click();
      await page.waitForFunction(()=>document.querySelector('[data-turn]').textContent.includes('Your move'));
      assert.equal(await page.locator('.squares7 button').first().getAttribute('data-square'),'h1');
      await page.locator('[data-close]').click();
      await page.waitForSelector('dialog.coach7',{state:'detached'});
      const result=await page.evaluate(async fen=>{
        const api=await import('/src/engine/engineAdapter.js');
        const {DEFAULT_POSITION}=await import('/assets/chess.mjs');
        await api.init();
        const end=await api.analyzePosition(fen);
        const opening=await api.analyzePosition(DEFAULT_POSITION,{useBook:true});
        const mate=await api.analyzePosition('7k/5Q2/6K1/8/8/8/8/8 w - - 0 19',{tablebase:false});
        api.terminate();
        return {source:end.tablebase,move:end.bestMove,book:opening.book,threads:mate.threads,nnue:mate.nnue,
          mate:mate.mateIn,isolated:crossOriginIsolated,cores:navigator.hardwareConcurrency};
      },fixture);
      console.log({width,...result,errors});
      assert.equal(result.source,'syzygy');
      assert.equal(result.move,'d1h1');
      assert.equal(result.book,true);
      assert.equal(result.mate,1);
      if (result.isolated && result.cores>1) assert.ok(result.threads>1);
      else assert.equal(result.threads,1);
      if (process.env.REQUIRE_NNUE==='1') assert.equal(result.nnue,true);
      // Drive a signed-in save using an isolated account fixture. A transport
      // failure must keep the game ID and allow an idempotent retry.
      // The lobby pins its profile at load time. Use an isolated local
      // fixture page without the lobby's immutable guest profile.
      await page.goto(new URL('/study-room/',url).href);
      await page.evaluate(async()=>{
        const {openCoaches}=await import('/src/engine/coachRoom.js');
        window.academyLocalProfile=crypto.randomUUID();
        window.saves=[];
        openCoaches({rpc:async(name,args)=>{
          if(name==='academy_coach_record') return {wins:2,draws:1,losses:0,recent:[{elo:900,outcome:'W'}]};
          if(name!=='academy_save_coach_game') throw Error('Unexpected RPC');
          window.saves.push(args);
          if(window.saves.length===1) throw Error('Interrupted response');
          return args.p_game;
        }});
      });
      await page.waitForFunction(()=>document.querySelector('[data-record]')?.textContent.includes('Latest first'));

      await page.locator('[data-start]').click();
      for (const key of ['d2','d4']) await square(key).click();
      await page.locator('[data-resign]').click();
      await page.locator('[data-saved] button').click();
      await page.waitForFunction(()=>document.querySelector('[data-saved]')?.textContent.includes('Practice saved'));
      const [one,two]=await page.evaluate(()=>window.saves);
      assert.deepEqual(one,two);
      assert.equal(one.p_result,'0-1');
      assert.equal(one.p_persona,'crownforge');
      assert.equal(one.p_elo,0);
      assert.equal(one.p_moves[0],'d2d4');
      await page.evaluate(()=>{window.inMatch=true;});
      await page.waitForSelector('dialog.coach7',{state:'detached'});
      assert.deepEqual(errors,[]);
      await context.close();
    }
  } finally {await browser?.close();server.closeAllConnections();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
