// Real browser, Chessground and WASM. All remote services are isolated fixtures.
const assert = require('node:assert/strict');
const {chromium,webkit} = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const data = require('../src/growth/guides-data.json');
const url = 'https://academy.test';
const slug = 'ABCD1234efgh5678IJKL90';
const id = 'aaa00000-0000-4000-8000-000000000001';
const pgn = '[White "PrivateName"]\n[Black "Player"]\n[Result "1-0"]\n\n1. e4 {secret note} e5 2. Nf3 Nc6 3. Bc4 d6 4. Nc3 Bg4 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0';
const challenge = {id,is_daily:true,daily_date:new Date().toISOString().slice(0,10),
  title:'Test',fen:data[3].fen,player_color:'w',eval_cp:-380,survival_probability:10,attempts_count:2,saves_count:1};
(async()=>{
  const browser = await (process.env.ENGINE==='webkit'?webkit:chromium).launch(
    process.env.GROWTH_BROWSER ? {executablePath:process.env.GROWTH_BROWSER} : {});
  let snapshot, calls = 0, events = [], errors = [];
  try {
    const ctx = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',hasTouch:true});
    await ctx.routeWebSocket(/.*/,ws=>ws.close());
    await ctx.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}});
    });
    await ctx.route('**/*',async route=>{
      const r = route.request(), u = new URL(r.url());
      if (u.origin===url) {
        const file=path.resolve('.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
        if (file.startsWith(process.cwd()+path.sep) && fs.existsSync(file)) return route.fulfill({path:file});
      }
      if (u.host==='lichess.org') return route.fulfill({contentType:'application/x-ndjson',body:JSON.stringify({
        players:{white:{user:{name:'Opponent'},rating:1500},black:{user:{name:'Player'}}},
        variant:'standard',clock:{initial:300,increment:2},winner:'white',status:'mate',pgn
      })+'\n'});
      if (u.host==='api.chess.com') {
        if (u.pathname.endsWith('archives')) return route.fulfill({json:{archives:['https://api.chess.com/pub/player/player/games/2026/12']}});
        return route.fulfill({json:{games:[{white:{username:'Opponent',result:'win',rating:850},black:{username:'Player',result:'checkmated'},time_control:'300+0',rules:'chess',pgn}]}});
      }
      if (u.host.endsWith('.supabase.co')) {
        const key=u.pathname.split('/').pop();
        if (key==='track_growth') {
          assert(!r.headers().authorization && !r.headers().referer);
          events.push(r.postDataJSON());return route.fulfill({status:204});
        }
        if (key==='review-coach') {
          const pairs=r.postDataJSON(); assert(!r.postData().includes('Player'));
          return route.fulfill({json:{topics:pairs.map(()=>'checks')}});
        }
        if (key==='publish_review') {
          const args=r.postDataJSON(); calls++;
          snapshot={slug,summary_json:args.p_summary,pgn:args.p_pgn,engine_version:args.p_engine,turning_point_fen:args.p_fen};
          return route.fulfill({json:slug});
        }
        if (key==='get_public_review') return route.fulfill({json:snapshot});
        if (key==='daily_comeback') return route.fulfill({json:id});
        if (key==='comeback_challenges') return route.fulfill({json:[challenge]});
        if (key==='record_comeback_attempt') return route.fulfill({status:204});
      }
      return route.abort();
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(45000);
    page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
    page.on('console',m=>{if (/content security policy/i.test(m.text())) errors.push(m.text())});
    const $ = s => page.locator(s).first();
    const size = async width=>{
      await page.setViewportSize({width,height:844});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+page.url()+' '+width);
    };
    const select = async site=>{
      await $('.growth-search select').selectOption(site);
      await $('.growth-search input').fill('player');
      await $('.growth-search button').click();
      await $('.growth-games button[data-result=Loss]').waitFor();
      assert.match(await $('.growth-games').innerText(),/Opponent/);
      await $('.growth-games button').click();
    };
    const move = async lan=>{
      for (const square of [lan.slice(0,2),lan.slice(2,4)]) {
        const pos=await $('.growth-grid [data-square="'+square+'"]').boundingBox();
        assert(pos);await page.touchscreen.tap(pos.x+pos.width/2,pos.y+pos.height/2);
      }
    };
    await page.goto(url+'/');
    await $('[data-comeback]').click();
    await select('lichess');console.log('Selected Lichess game');
    await $('.growth-stage cg-board').waitFor();
    assert.match(await $('.growth-stage [role=status]').innerText(),/Black/);
    assert.equal(await $('.growth-grid button').getAttribute('data-square'),'h1');
    await $('dialog.growth-dialog button').click();
    await $('#closeReview').click();
    await $('[data-review]:visible').click();
    await select('chess');console.log('Selected Chess.com game');
    await $('.growth-report cg-board').waitFor();
    await page.evaluate(()=>sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({user:{id:'fixture'},access_token:'fixture'})));
    await page.getByText('Add AI Coach prompts',{exact:true}).click();
    await page.getByText(/· AI Coach/).first().waitFor();
    const fen=await $('.growth-grid').getAttribute('data-fen');
    const note=await $('.growth-note').innerText();
    await page.getByText('Share Review Link',{exact:true}).click();
    await page.waitForFunction(()=>window.copied);
    assert.equal(await page.evaluate(()=>window.copied),'https://gmacademy.app/game-review/?id='+slug);
    assert.doesNotMatch(snapshot.pgn,/PrivateName|Player|secret note/);
    await page.getByText('Copy Review Link',{exact:true}).click(); assert.equal(calls,1);
    await page.evaluate(()=>sessionStorage.clear());
    await page.goto(url+'/game-review/?id='+slug);
    await $('#growth-review cg-board').waitFor();
    assert.equal(await $('.growth-grid').getAttribute('data-fen'),fen);
    assert.equal(await $('.growth-note').innerText(),note);
    await page.getByText('Next →',{exact:true}).first().click();
    assert.notEqual(await $('.growth-grid').getAttribute('data-fen'),fen);
    await size(320);await size(1440);
    console.log('PASS both importers, Black comeback, coaching, private PGN stripping, share round trip and anonymous navigation');
    for (const g of data) {
      await page.goto(url+'/lessons/'+g.slug+'/');
      await $('.growth-frame cg-board').waitFor();
      assert.equal(await $('.growth-grid').getAttribute('data-fen'),g.fen);
      await size(320);await size(1440);await size(390);
      if (g.slug==='italian-game-tactical-traps' || g.slug==='back-rank-mate-patterns') {
        await $('.growth-frame').scrollIntoViewIfNeeded();
        await move(g.slug==='italian-game-tactical-traps'?'c4f7':'e1e8');
        if (g.slug==='italian-game-tactical-traps') {
          await page.waitForFunction(()=>document.querySelector('.growth-line').textContent.includes('Ke7'));
          await move('c3d5');
        }
        await page.getByText('Checkmate. You won!').waitFor();
        await page.getByText('Restart',{exact:true}).click();
        assert.equal(await $('.growth-grid').getAttribute('data-fen'),g.fen);
      }
      console.log('PASS guide',g.slug);
    }
    await page.goto(url+'/comeback/daily/');
    await $('#status').getByText(/Your move/).waitFor();
    for (const s of ['e1','e8']) await $('#board [data-square="'+s+'"]').click();
    await $('#copy-result-card').click();
    assert.match(await page.evaluate(()=>window.copied),/Saved from -3.8 in 1 move vs. Stockfish 19/);
    await $('#again').click();
    assert(await $('#copy-result-card').isHidden());
    assert(events.some(e=>e.p_event==='comeback_won'));
    assert(events.some(e=>e.p_event==='review_completed' && e.p_prior===1));
    assert(events.every(e=>Object.keys(e).length===2));
    const before=events.length;
    await page.evaluate(async()=>{
      Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
      (await import('/src/growth/funnelTracker.js')).track('guest_converted');
    });
    await page.waitForTimeout(200);
    assert.equal(events.length,before);assert.deepEqual(errors,[]);
    console.log('PASS daily result, restart, aggregate tracker and GPC');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
