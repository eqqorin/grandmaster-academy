const assert = require('node:assert/strict');
const fs = require('node:fs');

module.exports = async function landingDialogs(browser, width) {
  const touch = width === 390;
  const page = await browser.newPage({
    viewport: {width, height: 850}, hasTouch: touch, serviceWorkers: 'block'
  });
  try {
    const origin = 'https://academy.test';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const path = url.pathname.slice(1) || 'index.html';
      if (url.origin !== origin || !/^(assets\/)?[\w.-]+$/.test(path) || !fs.existsSync(path)) {
        return route.abort();
      }
      return route.fulfill({path});
    });
    await page.goto(origin + '/');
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
        if (escape) await page.keyboard.press('Escape');
        else if (touch) await page.touchscreen.tap(2, 2);
        else await page.mouse.click(2, 2);
        await dialogs.waitFor({state: 'detached', timeout: 5000});
        assert.ok(await trigger.evaluate(node => node === document.activeElement));
      }
    }
  } finally {
    await page.close();
  }
};
