// Public homepage exercises use a local origin with synthetic storage and no member session.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function homepage(browser, width) {
  const origin = 'https://academy.test';
  const touch = width < 800;
  const page = await browser.newPage({
    viewport: {width, height: width === 320 ? 700 : 875}, hasTouch: touch,
    reducedMotion: 'reduce', serviceWorkers: 'block'
  });
  const errors = [], requests = [];
  page.setDefaultTimeout(7000);
  page.on('pageerror', e => errors.push(e.message));
  const click = item => touch ? item.tap() : item.click();
  const fits = async name => assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    name + ' overflow at ' + width
  );
  try {
    await page.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      const file = path.resolve('.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
      requests.push(url.pathname);
      if (url.origin !== origin || req.method() !== 'GET' ||
          !file.startsWith(process.cwd() + path.sep) || !fs.existsSync(file)) return route.abort();
      return route.fulfill({path: file});
    });
    await page.addInitScript(() => localStorage.setItem('gm-analytics115-off', '1'));
    await page.goto(origin + '/academy-shell.html');
    const home = page.locator('#landing86 #academy268');
    const nav = home.locator('#gm-navigation'), menu = home.locator('#gm-menu');
    const board = home.locator('#gm-board'), turn = home.locator('#gm-turn');
    const cell = sq => board.locator('[data-square="' + sq + '"]');
    await cell('e1').waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    assert.ok(await page.evaluate(()=>{
      const links=[...document.querySelectorAll('link[rel=stylesheet]')];
      return links.length>0 && links.every(x=>x.sheet && !x.disabled && (!x.media||matchMedia(x.media).matches))
        && !document.getElementById('mateBoard').hasAttribute('aria-busy');
    }), 'enhancement sheets active and playable board ready');
    assert.ok(!requests.some(p=>p.endsWith('/assets/chess.mjs')),'fixed preview avoids full chess import');
    if(width===1440){
      for(const w of [941,1032,1440]){
        await page.setViewportSize({width:w,height:875});
        assert.ok(await nav.evaluate(n=>{
          const s=getComputedStyle(n),box=n.getBoundingClientRect();
          return s.overflowX==='visible'&&s.overflowY==='visible'&&
            box.left>=n.previousElementSibling.getBoundingClientRect().right-1&&
            box.right<=n.nextElementSibling.getBoundingClientRect().left+1&&
            n.nextElementSibling.getBoundingClientRect().right<=innerWidth;
        }), 'Unclipped desktop navigation at '+w);
        const toggle=nav.locator('summary');
        await click(toggle);
        assert.ok(await nav.locator('.more a').last().evaluate(a=>{
          const b=a.getBoundingClientRect();
          return a.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
        }), 'Last More link accessible at '+w);
        await click(toggle);
      }
    }
    assert.equal(await page.locator('h1:visible').count(), 1);
    const headline = home.locator('#gm-title');
    assert.equal((await headline.innerText()).replace(/\s+/g, ' ').trim(), 'Turn your last mistake into your next lesson.');
    const lines = await headline.locator('#promise240 > span, #promise240 > em').evaluateAll(nodes =>
      nodes.map(node => {
        const box = node.getBoundingClientRect(), hero = node.closest('.hero').getBoundingClientRect();
        return box.width > 0 && box.height > 0 && box.left >= Math.max(0, hero.left) - 1 &&
          box.right <= Math.min(innerWidth, hero.right) + 1 && box.top >= hero.top - 1 && box.bottom <= hero.bottom + 1;
      })
    );
    assert.deepEqual(lines, [true, true], 'Both headline lines fit the homepage hero at ' + width);
    assert.equal(await home.locator('[data-pop],#gm-member,#gm-guestView,#gm-mode').count(), 0);
    assert.equal(await board.locator('[data-square]').count(), 64);
    assert.equal(await board.evaluate(el => getComputedStyle(el).touchAction), 'none');
    const shape = await board.boundingBox();
    assert.ok(shape.width >= 235 && Math.abs(shape.width - shape.height) < 3, JSON.stringify(shape));
    await fits('Homepage');
    assert.equal(await home.locator('.intro .benefits').isVisible(),true);
    await click(home.locator('.intro a[href="#gm-challenge"]'));
    assert.ok(await home.locator('#gm-challenge').evaluate(el=>document.activeElement===el));
    assert.ok(await home.locator('#mateBoard').evaluate(el=>el.getBoundingClientRect().top>=0));
    fs.mkdirSync('test-artifacts', {recursive:true});
    await page.screenshot({path: 'test-artifacts/home268-' + width + '.jpg', quality: 84, animations:'disabled'});
    const paths=home.locator('.levelList272');
    assert.deepEqual(await paths.locator('h3').allTextContents(),['Beginner','Intermediate','Advanced']);
    for(const slug of ['about','features','learning-approach','contact','blog','coaches'])
      assert.equal(await nav.locator('a[href="/'+slug+'/"]').count(),1);
    await fits('Learning paths');
    await click(paths.locator('[data-lesson="0"]'));
    assert.equal(await home.locator('#gm-paths').count(),0);
    assert.match(await turn.innerText(), /Openings/);
    if (width <= 768) {
      await menu.press('Enter');
      assert.ok(await nav.evaluate(n=>n.contains(document.activeElement)), 'Focus enters mobile menu');
      await page.keyboard.press('Escape');
      assert.ok(await menu.evaluate(n=>n===document.activeElement));
      assert.equal(await menu.getAttribute('aria-expanded'),'false');
      await click(menu);
      assert.equal(await menu.getAttribute('aria-expanded'), 'true');
    }
    const curriculum=nav.getByRole('link', {name:'Curriculum', exact:true});
    assert.equal(await curriculum.getAttribute('href'),'/curriculum/');
    await click(curriculum);
    await page.waitForURL(origin + '/curriculum/');
    await page.locator('#topics').waitFor();
    await fits('Curriculum');
    await click(page.locator('a[href="/#openings"]'));
    await page.waitForURL(origin+'/#openings');
    await page.waitForFunction(()=>document.getElementById('gm-turn').textContent.includes('Openings'));
    await page.goto(origin + '/academy-shell.html');
    await cell('e1').waitFor();
    if (width <= 768) assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    await click(home.locator('#heroNext291'));
    await page.waitForFunction(() => {
      const r = document.getElementById('gm-lesson').getBoundingClientRect();
      return r.top >= -2 && r.top < innerHeight / 2;
    });
    if(width===320){
      await page.setViewportSize({width:320,height:568});
      await click(home.locator('#heroNext291'));
      console.log('Small phone board after lesson CTA',await board.boundingBox());
      await page.waitForFunction(()=>{
        const b=document.querySelector('#gm-board').getBoundingClientRect();
        return b.top>=0 && b.bottom<=innerHeight && b.width>=235;
      });
      await page.setViewportSize({width,height:700});
    }
    const subjects = home.locator('.subjects button[data-lesson]');
    const primary = [
      ['f1','c4','Bc4','bishop'], ['c3','d5','Nd5','knight'], ['c7','c8','c8=R','rook'],
      ['d5','f6','Nf6+','knight'], ['e1','e8','Re8#','rook']
    ];
    assert.equal(await subjects.count(),primary.length);
    for(const [i,[from,to,san,piece]] of primary.entries()){
      await click(subjects.nth(i));
      assert.match(await turn.innerText(),/White to move/);
      await click(home.locator('#gm-help'));
      assert.ok((await home.locator('#gm-feedback').innerText()).length>10);
      await click(home.locator('#gm-reset'));
      await click(cell(from));await click(cell(to));
      if(i===2){
        for(const action of ['Escape','Cancel']){
          assert.ok(await home.locator('#gm-help').isDisabled());
          if(action==='Escape')await page.keyboard.press(action);
          else await click(home.locator('#gm-cancelPromotion'));
          assert.ok(await home.locator('#gm-promote').isHidden());
          assert.ok(await cell(from).evaluate(el=>el===document.activeElement));
          assert.equal(await cell(from).getAttribute('aria-pressed'),'false');
          assert.ok(await home.locator('#gm-help').isEnabled());
          await click(cell(from));await click(cell(to));
        }
        await click(home.locator('[data-promote="q"]'));
        assert.match(await home.locator('#gm-feedback').innerText(),/stalemate/i);
        assert.equal(await cell(from).getAttribute('aria-label'),'c7 white pawn');
        await click(cell(from));await click(cell(to));
        await click(home.locator('[data-promote="r"]'));
      }
      const result=await turn.innerText();
      assert.ok(result.includes(san)&&result.includes('Correct'),width+' '+result);
      assert.equal(await cell(from).getAttribute('aria-label'),from+' empty');
      assert.equal(await cell(to).getAttribute('aria-label'),to+' white '+piece);
      await fits('Main lesson '+i);
    }
    await click(home.locator('.extras272 summary'));
    const extra=home.locator('.extras272 [data-lesson]');
    const moves = [
      ['g1','f3','Nf3','knight'], ['c3','d5','Nd5','knight'], ['g7','g8','g8=Q+','queen'],
      ['e5','f7','Nf7+','knight'], ['e1','e8','Re8#','rook']
    ];
    assert.equal(await extra.count(), moves.length);
    for (const [i,[from,to,san,piece]] of moves.entries()) {
      await click(extra.nth(i));
      assert.match(await turn.innerText(), /White to move/);
      if (i === 0) {
        await click(cell('g1'));
        await click(cell('h3'));
        assert.doesNotMatch(await turn.innerText(), /Correct/);
        assert.equal(await cell('g1').getAttribute('aria-label'), 'g1 white knight');
        await click(home.locator('#gm-help'));
        assert.match(await home.locator('#gm-feedback').innerText(), /f3/);
        await click(home.locator('#gm-reset'));
      }
      await click(cell(from));
      await click(cell(to));
      const result = await turn.innerText();
      assert.ok(result.includes(san) && result.includes('Correct'), width + ' ' + result);
      assert.equal(await cell(from).getAttribute('aria-label'), from + ' empty');
      assert.equal(await cell(to).getAttribute('aria-label'), to + ' white ' + piece);
      await fits('Lesson ' + i);
    }
    assert.ok(!requests.some(p => /\/(?:account\.js|member220\.html)$/.test(p)), 'Public lessons must not load account code');
    // Sign-up must remain sign-up even after following a section link on a cold visit.
    await click(home.locator('#join240'));
    const authTheme=async control=>{
      const row=await require('./theme271.cjs').inspect(page,'#access90','Guest '+control);
      assert.match(row.title,/GM268Serif/);
      assert.ok(await page.locator(control).evaluate(b=>getComputedStyle(b).backgroundImage==='none' && getComputedStyle(b).backgroundColor==='rgb(16, 88, 68)' && getComputedStyle(b).color==='rgb(255, 255, 255)'),control+' Academy action');
    };
    await page.locator('#access90[open] #years131').waitFor();
    await authTheme('#ageGate131 button');
    assert.equal(await home.locator('#gm-paths').count(),0);
    await click(page.locator('#dismissAccount90'));
    await page.locator('#access90[open]').waitFor({state:'detached'});
    await click(page.locator('#login86'));
    await page.locator('#access90[open] #email').waitFor();
    await authTheme('#passwordLogin');
    assert.equal(await page.locator('#years131').isVisible(), false);
    assert.equal(await page.locator('#stay108').isChecked(),false);
    const deliveries=[];
    await page.route('**/auth/v1/otp*',route=>{
      const req=route.request();
      deliveries.push([new URL(req.url()),req.postDataJSON()]);
      return route.fulfill({json:{},headers:{'access-control-allow-origin':'*'}});
    });
    await page.route('**/auth/v1/verify',route=>route.fulfill({
      status:403,json:{code:'otp_expired'},headers:{'access-control-allow-origin':'*'}
    }));
    await page.locator('#email').fill('fixture@example.invalid');
    await click(page.locator('#emailAccess109 summary'));
    await click(page.locator('#sendCode'));
    await page.locator('#sendCode[data-cooldown="true"]').waitFor();
    assert.equal(deliveries.length,1);
    const [[dest,body]]=deliveries;
    assert.equal(dest.searchParams.get('redirect_to'),origin+'/');
    assert.equal(body.create_user,false);
    assert.equal(body.code_challenge_method,'s256');
    assert.match(body.code_challenge,/^[A-Za-z0-9_-]{43}$/);
    assert.ok(await page.locator('#sendCode').isDisabled());
    await page.locator('#code').fill('12345678');
    await click(page.locator('#signIn'));
    await page.locator('#emailStatus109').filter({hasText:'Invalid or expired'}).waitFor();
    assert.ok(await page.locator('#sendCode').isDisabled());
    await page.locator('#email').fill('other@example.invalid');
    assert.equal(await page.locator('#code').inputValue(),'');
    assert.ok(await page.locator('#sendCode').isEnabled());
    await fits('email sign-in');
    await page.goto(origin+'/lessons/knight-fork/');
    const squares=page.locator('.squares243 [data-cell]');
    await squares.first().waitFor();
    assert.equal(await squares.evaluateAll(nodes=>nodes.filter(n=>n.tabIndex===0).length),1);
    await squares.first().focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.cell),'b8');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()),'Hint');
    await click(page.getByRole('button',{name:'Show move'}));
    assert.doesNotMatch(await page.locator('.study243 [role=status]').innerText(),/Nf7\+ · Nf7\+/);
    assert.deepEqual(errors, []);
    console.log('PASS homepage, navigation, ten lessons, hints, reset, signup and login', width);
  } finally { await page.close(); }
};
