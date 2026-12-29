// Self-contained public practice fixture. No production hosts or account data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
module.exports=async browser=>{
  const origin='https://practice.invalid';
  const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
  const issues=[];
  const mime={'.mjs':'application/javascript','.js':'application/javascript','.css':'text/css','.html':'text/html','.woff2':'font/woff2','.png':'image/png'};
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>issues.push(e.message));
  try {
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url());
      const local=path.resolve('.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
      if(url.origin!==origin||!local.startsWith(process.cwd()+path.sep)||r.request().method()!=='GET'){
        issues.push('Unexpected request');
        return r.abort();
      }
      if (!fs.existsSync(local)) return r.fulfill({status:404});
      return r.fulfill({path:local,contentType:mime[path.extname(local)]||'text/plain'});
    });
    const game=origin+'/game-review/';
    await page.goto(game);
    const cell=s=>page.locator('[data-square="'+s+'"]');
    const play=async (a,b)=>{await cell(a).click();await cell(b).click()};
    await cell('h5').waitFor();
    const selected=()=>page.locator('.tasks button[aria-pressed=true]').evaluate(b=>
      [b.id,getComputedStyle(b).backgroundColor,getComputedStyle(b).color]);
    assert.deepEqual(await selected(),['attack','rgb(16, 88, 68)','rgb(255, 255, 255)']);
    assert.equal(await page.locator('#position button').count(),64);
    for(const [width,height] of [[320,680],[390,844],[768,1024],[1366,850]]) {
      await page.setViewportSize({width,height});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow at '+width);
      const rect=await page.locator('#position').boundingBox();
      assert.ok(Math.abs(rect.width-rect.height)<2&&rect.width>=235,'board shape at '+width);
    }
    await page.setViewportSize({width:390,height:844});
    await play('h5','e2');
    assert.match(await page.locator('#response').textContent(),/saves the queen/);
    await play('c4','f7');
    assert.match(await page.locator('#response').textContent(),/Correct · Bxf7#/);
    await page.locator('#reset').click();
    await cell('h5').focus();
    for(const key of ['Enter','ArrowUp','ArrowUp','ArrowLeft','ArrowLeft','Enter'])await page.keyboard.press(key);
    assert.match(await page.locator('#response').textContent(),/Correct · Qxf7#/);
    await page.locator('#next').click();
    assert.deepEqual(await selected(),['defend','rgb(16, 88, 68)','rgb(255, 255, 255)']);
    await play('g8','f6');
    assert.match(await page.locator('#response').textContent(),/Qxf7#/);
    await play('d8','e7');
    assert.match(await page.locator('#response').textContent(),/Correct · Qe7/);
    await page.goto(game+'#compare');
    await page.locator('#timer').click();
    await page.locator('#notes').fill('Test the back rank');
    await play('d5','d6');
    await page.locator('#rubric').waitFor();
    assert.equal(await page.locator('#notes').inputValue(),'Test the back rank');
    await page.locator('#clear').click();
    assert.equal(await page.locator('#notes').inputValue(),'');
    await page.addInitScript(()=>localStorage.setItem('gm-analytics115-off','1'));
    await page.goto(game+'?utm_source=youtube&utm_campaign=academy_chess&utm_medium=organic_social&utm_content=20270106_12_tactic');
    await cell('h5').waitFor();
    assert.equal(await page.locator('a.start').getAttribute('href'),'/?join=1&next=gameReview');
    assert.deepEqual(issues,[]);
  } finally {await page.close()}
};
