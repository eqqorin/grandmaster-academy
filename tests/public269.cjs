const assert = require('node:assert/strict');
const fs = require('node:fs');

module.exports = async function public269(browser, width, base) {
  const origin = new URL(base).origin;
  const page = await browser.newPage({
    viewport: { width, height: 844 }, hasTouch: width < 800,
    acceptDownloads: true, serviceWorkers: 'block', colorScheme: width < 800 ? 'light' : 'dark'
  });
  try {
    await page.route('**/*', route => {
      const u = new URL(route.request().url());
      const path = u.pathname.slice(1) + (u.pathname.endsWith('/') ? 'index.html' : '');
      if (u.origin !== origin || !/^(?:[\w-]+\/)*[\w.-]+$/.test(path) || !fs.existsSync(path)) return route.abort();
      if (path === 'resources/training-sheet.txt') return route.continue();
      return route.fulfill({ path });
    });
    for (const route of ['/', '/about/', '/programs/', '/curriculum/', '/coaches/', '/features/',
      '/learning-approach/', '/resources/', '/blog/', '/cookies/', '/contact/', '/privacy/', '/terms/']) {
      const location = width + 'px ' + route;
      const response = await page.goto(origin + (route === '/' ? '/academy-shell.html' : route));
      assert.ok(response.ok(), location);
      await require('./footer270.cjs')(page, location);
      const result = await page.evaluate(async () => {
        await document.fonts.ready;
        const footer = document.querySelector(window.location.pathname === '/' ? '#landing86 .gmFoot269' : '.gmFoot269');
        return {
          theme: Array.from(document.styleSheets).some(sheet => sheet.href &&
            new URL(sheet.href).pathname === '/academy269.css' && !sheet.disabled && sheet.cssRules.length > 0),
          canonical: document.querySelector('link[rel="canonical"]')?.href,
          headings: document.querySelectorAll('h1').length,
          visible: !!footer?.getClientRects().length,
          links: Array.from(footer?.querySelectorAll('a[href]') || [], a => a.pathname),
          overflow: document.documentElement.scrollWidth - innerWidth
        };
      });
      assert.ok(result.theme, location + ' missing Academy theme');
      assert.equal(result.canonical, 'https://gmacademy.app' + route, location);
      assert.equal(result.headings, 1, location + ' headline count');
      assert.ok(await page.locator('h1').isVisible(), location + ' headline hidden');
      assert.ok(result.overflow <= 1, location + ' overflows by ' + result.overflow + 'px');
      assert.ok(result.visible, location + ' footer hidden');
      for (const path of ['/contact/', '/programs/', '/cookies/']) {
        assert.ok(result.links.includes(path), location + ' footer missing ' + path);
      }
      if (route === '/blog/') {
        if(width===390){
          const menu=page.locator('header .navToggle291');
          await menu.press('Enter');
          assert.ok(await page.locator('header #nav').evaluate(nav=>nav.contains(document.activeElement)));
          await page.keyboard.press('Escape');
          assert.equal(await menu.getAttribute('aria-expanded'),'false');
          assert.ok(await menu.evaluate(el=>el===document.activeElement));
          for(const size of [521,650,651,1050,1051,390]){
            await page.setViewportSize({width:size,height:844});
            await page.waitForFunction(narrow=>
              !!document.querySelector('header #nav .join')===narrow,size<=650);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),
              'Header fits at '+size);
            assert.equal(await page.locator('header .join').count(),1,'One account button at '+size);
            assert.ok(await page.locator('header .sign').isVisible(),'Sign in at '+size);
          }
        }
        const posts=page.locator('[data-post]:visible');
        assert.equal(await posts.count(),6);
        await page.locator('[data-filter="5"]').click();
        assert.equal(await posts.count(),1);
        assert.match(await posts.innerText(),/stalemate/);
        await page.locator('[data-filter="0"]').click();
        assert.equal(await posts.count(),6);
      }
      if (route === '/coaches/') {
        const profile = page.locator('.coach-profile');
        assert.ok(await profile.isVisible(), location);
        assert.match(await profile.innerText(), /My Coach/i);
        assert.match(await profile.innerText(), /automated/i);
      }
      if (route === '/contact/') {
        await page.locator('main [data-support]').click();
        const form=page.locator('dialog[open]#support291 form');
        assert.ok(await form.isVisible());
        assert.deepEqual(await form.locator('option').allTextContents(),
          ['Bug Report','Crownforge / Board Issue','Account Help','General Feedback']);
        await form.locator('textarea').fill('Help with f7 & a club lesson');
        await form.locator('button[type=submit]').click();
        await page.locator('#supportStatus291').filter({hasText:'could not be confirmed'}).waitFor();
        assert.equal(await form.locator('textarea').inputValue(),'Help with f7 & a club lesson');
        await page.keyboard.press('Escape');
        await page.locator('#support291').waitFor({state:'detached'});
      }
      if (route === '/resources/') {
        const link = page.locator('a[download][href="/resources/training-sheet.txt"]');
        assert.ok(await link.isVisible(), location + ' review sheet');
        const [download] = await Promise.all([page.waitForEvent('download', { timeout: 6000 }), link.click()]);
        assert.equal(download.suggestedFilename(), 'training-sheet.txt');
        const sheet = fs.readFileSync(await download.path(), 'utf8');
        assert.equal(sheet, fs.readFileSync('resources/training-sheet.txt', 'utf8'));
        assert.match(sheet, /Ten-minute game review/);
      }
    }
    // Include every indexed route with scripts enabled and external requests blocked.
    const indexed=[...fs.readFileSync('sitemap.xml','utf8').matchAll(/<loc>([^<]+)<\/loc>/g)];
    const errors=[];
    await require('./quick337.cjs').offlineLobby(page);
    page.on('pageerror',e=>errors.push([page.url(),e.message]));
    for(const [,url] of indexed){
      const path=new URL(url).pathname;
      const res=await page.goto(origin+path);
      assert.ok(res.ok(),url);
      if(path==='/')await page.locator('#presence').filter({hasText:'Lobby reconnecting'}).waitFor();
      // The puzzle loads its position asynchronously. Verify the board has
      // painted before navigating away and interrupting the asset request.
      if(path==='/puzzle/'){
        await page.waitForFunction(()=>document.querySelectorAll('#board > button').length===64);
        assert.equal(await page.locator('#board > button').count(),64);
      }
      const result=await page.evaluate(async()=>{
        await document.fonts.ready;
        return {
          overflow:document.documentElement.scrollWidth-innerWidth,
          admin:document.querySelectorAll('#adminPanel,#publicInbox291').length,
          invalid:[...document.links].filter(a=>['','#'].includes(a.getAttribute('href')?.trim())).length
        };
      });
      assert.ok(result.overflow<=1,width+'px '+url+' overflow '+result.overflow);
      assert.equal(result.admin,0,url+' guest admin UI');
      assert.equal(result.invalid,0,url+' placeholder link');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS rendered public routes',indexed.length,width);
    console.log('PASS public Academy theme, navigation, coaching, contact and resource download at ' + width + 'px');
  } finally {
    await page.close();
  }
};
