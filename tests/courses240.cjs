const assert=require('node:assert/strict');
const fs=require('node:fs');
module.exports=async function courses(browser,width){
  const origin='https://academy.test';
  const page=await browser.newPage({viewport:{width,height:844},hasTouch:width<800,serviceWorkers:'block',colorScheme:width===390?'light':'dark'});
  try{
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      const path=u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':'');
      if(u.origin!==origin||!/^(?:[\w-]+\/){0,2}[\w.-]+$/.test(path)||!fs.existsSync(path))return route.abort();
      return route.fulfill({path});
    });
    await page.goto(origin+'/academy-shell.html');
    const join=page.locator('.pitch86 [data-auth="join"]');
    assert.equal(await join.locator('[data-t="join"]').textContent(),'Create Free Account');
    assert.ok(await join.isVisible());
    const links=await page.locator('#bar90 .links86 a,.pathStrip a,.levelList272 a').evaluateAll(nodes=>nodes.map(n=>n.pathname).filter(p=>!['/about/','/demo/'].includes(p)));
    assert.deepEqual([...new Set(links)].sort(),["/advanced-chess-strategy/","/beginner-chess-lessons/","/chess-tactics-course/","/coaches/","/contact/","/curriculum/","/families/","/game-review/","/intermediate-chess-training/","/online-chess-academy/","/study-room/","/study-room/chess-improvement/"]);
    const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' '+page.url());
    await fits();
    if(width<800)await join.tap();else await join.click();
    await page.locator('#access90[open]').waitFor({timeout:8000});
    const titles=new Set();
    for(const path of links){
      await page.goto(origin+path);
      await fits();
      titles.add(await page.title());
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://gmacademy.app'+path);
      assert.ok(await page.locator('meta[name=description]').getAttribute('content'));
      if(path==='/contact/'){
        assert.equal(await page.locator('h1').count(),1);
        await page.locator('main [data-support]').click();
        assert.ok(await page.locator('#support291 textarea').isVisible());
        assert.equal(await page.locator('a[href^="mailto:"]').count(),0);
        continue;
      }
      const destination={'/coaches/':'/game-review/#defend','/game-review/':'/?join=1&next=gameReview'}[path]||'/?join=1';
      assert.equal(await page.locator('.start').getAttribute('href'),destination);
      assert.equal(await page.locator('h1').count(),1);
      if(path==='/chess-tactics-course/'){
        const solution=page.locator('main details');
        assert.equal(await solution.locator('p').isVisible(),false);
        await solution.locator('summary').click();
        assert.ok(await solution.locator('p').isVisible());
      }
    }
    assert.equal(titles.size,12);
  }finally{await page.close()}
};
