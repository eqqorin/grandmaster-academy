const assert = require('node:assert/strict');
const fs = require('node:fs');

module.exports = async function landingDialogs(browser, width) {
  const touch = width === 390;
  const page = await browser.newPage({
    viewport: {width, height: 850}, hasTouch: touch, serviceWorkers: 'block'
  });
  const errors=[],requests=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>requests.push(r.url()));
  try {
    const origin = 'https://academy.test';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const path = url.pathname==='/puzzle/'?'puzzle/index.html':url.pathname.slice(1) || 'index.html';
      if (url.origin !== origin || !/^((?:assets|puzzle|quick)\/)?[\w.-]+$/.test(path) || !fs.existsSync(path)) {
        return route.abort();
      }
      return route.fulfill({path});
    });
    // Guests opting out must still have the complete playable preview without backend calls.
    await page.addInitScript(()=>{if(!location.search)localStorage.setItem('gm-analytics115-off','1')});
    await page.goto(origin + '/academy-shell.html');
    assert.equal(await page.locator('#inline240 #mateBoard button').count(),64);
    assert.doesNotMatch(await page.content(), /id="(?:shot86|zoom86|close86)"|Zoom in|http:\/\/gmacademy\.app/i);
    assert.ok(await page.locator('#landing86 .word86 img, [data-shot86] img').evaluateAll(images=>images.every(img=>img.src.startsWith('https://') && img.getAttribute('src').startsWith('/assets/'))));
    const dialogs = page.locator('#mateDemo, #shot86');
    assert.equal(await dialogs.count(), 0);
    assert.equal(await page.locator('.social136 a[href^="https:"][target="_blank"][rel~="noopener"][rel~="noreferrer"]').count(), 4);
    const triggers = page.locator('#tryMate, [data-shot86]');
    assert.equal(await triggers.count(), 3);
    for (let i = 0; i < 3; i++) {
      const trigger = triggers.nth(i);
      for (const escape of [false, true]) {
        console.log('Preview',width,i,escape?'Escape':'backdrop');
        await trigger.focus();
        if (touch) await trigger.tap();
        else await trigger.click();
        await dialogs.waitFor({state: 'visible', timeout: 5000});
        await require('./theme271.cjs').inspect(page,'#mateDemo[open],#shot86[open]','Guest dialog '+i);
        assert.equal(await dialogs.count(),1,'One activation opens exactly one dialog');
        if (i > 0) {
          await page.locator('#pan86 img').evaluate(img=>img.decode());
          await page.locator('#zoom86').click();
          assert.equal(await page.locator('#pan86.enlarge86').count(),1);
        }
        if (escape) await page.keyboard.press('Escape');
        else if (touch) await page.touchscreen.tap(2, 2);
        else await page.mouse.click(2, 2);
        await dialogs.waitFor({state: 'detached', timeout: 5000});
        assert.doesNotMatch(await page.content(), /id="(?:shot86|zoom86|close86)"|Zoom in/);
        assert.ok(await trigger.evaluate(node => node === document.activeElement));
      }
    }
    assert.equal(await page.locator('h1').count(),1);
    assert.equal(await page.locator('#account,#settings,#adminPanel,#online,#watch').count(),0);
    assert.ok(!requests.some(u=>u.includes('guest227.js')));
    await page.locator('#tryMate').click();
    const ground=page.locator('#mateDemo .cg-wrap');
    await ground.locator('cg-board piece.white.queen').waitFor().catch(async error=>{
      console.error("Focus view",errors,await page.evaluate(()=>['#mateDemo','#inline240','#mateBoard','.cg-wrap','piece.white.queen'].map(q=>{
        const el=document.querySelector(q);return [q,el?.clientWidth,el?.clientHeight,el?.isConnected];
      })));throw error;
    });
    assert.equal(await ground.evaluate(g=>getComputedStyle(g).touchAction),'none');
    assert.equal(await ground.locator('square.last-move').count(),2);
    assert.equal(await ground.locator('.cg-shapes line').count(),0);
    const boardHandle=await ground.elementHandle();
    await page.locator('#mateDemo [data-appearance233]').click();
    const drawer=page.locator('#appearance233');
    await drawer.waitFor();
    const studio=await require('./theme271.cjs').inspect(page,'#appearance233','Guest Studio');
    assert.match(studio.title,/GM268Serif/);
    assert.equal(await drawer.locator('[name=boardTheme]').inputValue(),'grandmaster');
    const boardColors=()=>page.evaluate(()=>['--light','--dark'].map(prop=>
      getComputedStyle(document.documentElement).getPropertyValue(prop).trim()));
    assert.deepEqual(await boardColors(),['#f5ecd8','#587b67']);
    assert.equal(await drawer.locator('[name=pack]').inputValue(),'Academy Hall');
    assert.equal(await drawer.locator('[name=pieceSet]').inputValue(),'sovereign');
    assert.equal(await drawer.locator('.sample233 > span').count(),16);
    assert.equal(await drawer.locator('.packs234 [data-cue]').count(),16);
    await drawer.locator('[data-pack="Zen Focus"] [data-cue=move]').click();
    assert.equal(await drawer.locator('[name=pack]').inputValue(),'Academy Hall');
    for(const id of ['sovereign','imperial','artisan','frost']){
      await drawer.locator('[name=pieceSet]').selectOption(id);
      assert.equal(await drawer.locator('.sample233 svg[data-family='+id+']').count(),12);
    }
    await drawer.locator('[name=zoom]').click();
    await drawer.locator('[name=pieceSet]').selectOption('marble');
    await drawer.locator('[name=boardTheme]').selectOption('green');
    await drawer.locator('[name=pack]').selectOption('Studio Crisp');
    await drawer.locator('[name=mute]').check();
    assert.ok(await drawer.locator('[name=preview]').isDisabled());
    assert.equal(await drawer.locator('.sample233 svg[data-family=marble]').count(),32);
    await drawer.locator('.done233').click();
    await drawer.waitFor({state:'detached'});
    assert.ok(await boardHandle.evaluate(g=>g===document.querySelector('#mateDemo .cg-wrap')));
    const appearance=await page.evaluate(()=>window.academyBoardTheme.read());
    assert.equal(appearance.theme,'green');
    assert.deepEqual(await boardColors(),['#ffffdd','#86a666'],'Player palette takes precedence');
    assert.equal(appearance.piece,'marble');
    assert.equal(appearance.audio.pack,'Studio Crisp');
    assert.equal(appearance.audio.muted,true);
    const invite = page.locator('#inline240 .mateInvite291');
    assert.equal(await invite.count(),0);
    assert.equal(await page.locator('#mateBoard').evaluate(b=>getComputedStyle(b).touchAction),'none');
    for(const square of ['h5','f7'])await page.locator('#mateBoard [data-at="'+square+'"] button').click();
    assert.equal(await invite.locator('a').getAttribute('href'),'/?join=1');
    assert.match(await invite.innerText(),/Nice find! Try another lesson or save your medal/);
    assert.ok(await page.locator('#heroNext291').isEnabled());
    await page.locator('#resetMate').click();
    assert.equal(await invite.count(),0);
    for(const square of ['h5','f7'])await page.locator('#mateBoard [data-at="'+square+'"] button').click();
    assert.equal(await invite.count(),1);
    await page.evaluate(()=>sessionStorage.setItem('gm-access-restricted131','1'));
    try{
      await invite.getByRole('checkbox').check();
      assert.ok(await invite.locator('.save323').isDisabled());
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('gm-pending-mates291')),null);
    } finally {
      await page.evaluate(()=>sessionStorage.removeItem('gm-access-restricted131'));
    }
    await page.keyboard.press('Escape');
    await dialogs.waitFor({state:'detached'});
    await page.locator('#casual227').click();
    const board=page.locator('#practice227');
    await board.locator('select[aria-label=Opponent]').selectOption('local');
    await require('./theme271.cjs').inspect(page,'#practice227','Guest practice');
    for(const square of ['e2','e4','e7','e5'])await board.locator('[data-at="'+square+'"] button').click();
    assert.equal(await board.locator('.guestRow [role=status]').innerText(),'White to move');
    await board.locator('[data-undo]').click();
    assert.equal(await board.locator('.guestRow [role=status]').innerText(),'Black to move');
    await page.keyboard.press('Escape');
    await board.waitFor({state:'detached'});
    await page.locator('#choices90 button').first().click();
    await board.getByText('Italian Game',{exact:true}).waitFor();
    await board.locator('[aria-label=Close]').click();
    await board.waitFor({state:'detached'});
    await page.locator('.guestLinks227 a').click();
    await page.locator('#board [data-square]').first().waitFor({timeout:8000});
    assert.equal(await page.locator('#board [data-square]').count(),64);
    assert.equal(await page.locator('h1').count(),1);
    assert.ok(!requests.some(u=>(u.includes('supabase.co') && !u.endsWith('/auth/v1/settings')) || u.includes('account.js') || u.includes('member220.html')));
    assert.deepEqual(errors,[]);

    await page.evaluate(()=>localStorage.removeItem('gm-analytics115-off'));
    const events=[];
    await require('./quick337.cjs').offlineLobby(page);
    await page.route('**/rpc/academy_video_*', route=>{
      const req=route.request();
      if (req.method()==='POST') events.push([req.url().split('/').pop(),req.postDataJSON()]);
      return route.fulfill({status:200,headers:{
        'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST,OPTIONS',
        'Access-Control-Allow-Headers':'apikey,content-type,authorization'
      },body:'null'});
    });
    const tagged=origin+'/?utm_source=youtube&utm_medium=organic_social&utm_campaign=academy_chess&utm_content=20261223_08_mate';
    async function openVideo(url) {
      await page.goto(url);
      await page.locator('#presence').filter({hasText:'Lobby reconnecting'}).waitFor();
      await page.evaluate(async()=> (await import('/video228.js')).creditVideo(null));
    }
    await openVideo(tagged);
    await openVideo(tagged);
    assert.equal(events.length,2);
    assert.deepEqual(events[0],events[1]);
    await openVideo(tagged.replace('youtube','tiktok'));
    await page.evaluate(async()=> (await import('/video228.js')).creditVideo('test'));
    assert.equal(events[3][0],'academy_video_signup228');
    assert.equal(events[3][1].platform,'tiktok');
    assert.deepEqual(events[2][1],events[3][1]);
    await openVideo(tagged.replace('mate','invalid'));
    await page.evaluate(()=>localStorage.setItem('gm-analytics115-off','1'));
    await openVideo(tagged);
    assert.equal(events.length,4);
    assert.ok(!requests.some(u=>u.includes('adminVideo228.js')));
    await page.evaluate(async()=>{
      const fixture=document.createElement('div');
      document.body.replaceChildren(fixture);
      await (await import('/adminVideo228.js')).showVideos(fixture,async()=>[
        {platform:'youtube',tag:'20261223_08_mate',visitors:40,signups:3}
      ],'fixture');
    });
    assert.match(await page.locator('table').innerText(),/7\.5%/);
    assert.deepEqual(errors,[]);
  } finally {
    await page.close();
  }
};
