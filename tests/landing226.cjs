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
      if (url.origin !== origin || !/^((?:assets|puzzle)\/)?[\w.-]+$/.test(path) || !fs.existsSync(path)) {
        return route.abort();
      }
      return route.fulfill({path});
    });
    await page.goto(origin + '/');
    assert.doesNotMatch(await page.content(), /id="(?:shot86|zoom86|close86)"|Zoom in|http:\/\/gmacademy\.app/i);
    assert.ok(await page.locator('#landing86 .word86 img, [data-shot86] img').evaluateAll(images=>images.every(img=>img.src.startsWith('https://') && img.getAttribute('src').startsWith('/assets/'))));
    const dialogs = page.locator('#mateDemo, #shot86');
    assert.equal(await dialogs.count(), 0);
    assert.equal(await page.locator('.social136 a[href^="https:"][target="_blank"][rel~="noopener"][rel~="noreferrer"]').count(), 5);
    const triggers = page.locator('#tryMate, [data-shot86]');
    assert.equal(await triggers.count(), 3);
    for (let i = 0; i < 3; i++) {
      const trigger = triggers.nth(i);
      for (const escape of [false, true]) {
        await trigger.focus();
        if (touch) await trigger.tap();
        else await trigger.click();
        await dialogs.waitFor({state: 'visible', timeout: 5000});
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
    await page.locator('#casual227').click();
    const board=page.locator('#practice227');
    await board.locator('select').selectOption('local');
    for(const square of ['e2','e4','e7','e5'])await board.locator('[data-at="'+square+'"] button').click();
    assert.equal(await board.locator('[role=status]').innerText(),'White to move');
    await board.locator('[data-undo]').click();
    assert.equal(await board.locator('[role=status]').innerText(),'Black to move');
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
    assert.ok(!requests.some(u=>u.includes('supabase.co') || u.includes('account.js') || u.includes('member220.html')));
    assert.deepEqual(errors,[]);
  } finally {
    await page.close();
  }
};
