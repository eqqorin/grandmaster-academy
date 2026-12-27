// The Academy shell retains the old board drills. Exercise the shipped public root separately.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

module.exports=async function quickPlay(browser){
  const origin='https://academy.test';
  const ctx=await browser.newContext({serviceWorkers:'block',hasTouch:true,viewport:{width:390,height:844}});
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(9000);
  try{
    await ctx.route('**/*',async r=>{
      const u=new URL(r.request().url());
      if(u.origin!==origin)return r.abort();
      const file=path.resolve('.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
      if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.abort();
      return r.fulfill({path:file});
    });
    await module.exports.offlineLobby(page);
    await page.goto(origin+'/');
    await page.locator('#presence').filter({hasText:'Lobby reconnecting'}).waitFor();
    const board=page.locator('#board');
    await board.locator('button').first().waitFor();
    assert.equal(await page.locator('main > section').count(),3);
    assert.equal(await page.locator('dialog[open],#landing86,#access90,#adminPanel').count(),0);
    assert.equal(await board.locator('button').count(),64);
    assert.equal(await page.locator('[data-time]').count(),3);
    assert.equal(await page.locator('.tools .tool').count(),3);
    assert.equal(await page.locator('.paths a').count(),3);
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    for(const [width,height] of [[360,800],[375,812],[390,844],[430,932],[740,844],[768,1024],[820,1180],[1024,768],[1280,720],[1440,900]]){
      await page.setViewportSize({width,height});
      const dim=await board.boundingBox();
      assert.ok(dim.y+dim.height<=height+0.01,width+' board below the fold');
      assert.ok(await board.locator('button').evaluateAll(nodes=>nodes.every(n=>{
        const r=n.getBoundingClientRect();return Math.min(r.width,r.height)>=44;
      })));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.ok(await page.locator('#start').isVisible());
    }
    await page.setViewportSize({width:320,height:568});
    const fit=page.getByRole('checkbox',{name:'Fit board'});
    assert.equal((await board.boundingBox()).width,352,'Full-size targets by default');
    await fit.check();
    assert.ok(await board.evaluate(b=>b.parentElement.scrollWidth<=b.parentElement.clientWidth),'All eight files fit');
    assert.equal(await board.locator('button').count(),64);
    assert.ok(await page.locator('#right').isHidden());
    await fit.uncheck();
    assert.ok(await page.locator('#right').isVisible());
    assert.equal((await board.boundingBox()).width,352);
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>scrollTo(0,0));
    await page.locator('#openNav').tap();
    await page.locator('#learn summary').tap();
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#mainNav').isHidden());
    await page.locator('[data-square=d2]').tap();
    await page.locator('[data-square=d4]').tap();
    assert.equal(await page.locator('[data-square=d4]').getAttribute('data-piece'),'wp');
    await page.locator('#puzzle').tap();
    assert.match(await page.locator('#matchTitle').innerText(),/Mate in one/);
    await page.locator('#lobby').tap();
    await page.locator('.secondary').tap();
    assert.ok(await page.locator('#review').isVisible());
    await page.keyboard.press('Escape');
    await page.locator('#review').waitFor({state:'hidden'});
    await page.locator('.signin').tap();
    await page.locator('#access90[open] #email').waitFor();
    assert.equal(await page.locator('#adminPanel').count(),0);
    await page.locator('#dismissAccount90').click();
    await page.locator('#start').waitFor();
    await page.locator('.join').tap();
    await page.locator('#years131').waitFor();
    assert.equal(await page.locator('#adminPanel').count(),0);
    await page.locator('#dismissAccount90').click();
    await page.locator('#start').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS three-section guest root, mobile menu, board, puzzle, review and 13+ return');
  }finally{await ctx.close()}
};

// Model a real unavailable lobby response, including the browser's preflight.
// Navigation tests must await this response before replacing the document.
module.exports.offlineLobby=page=>page.route('**/functions/v1/academy-quick337',r=>{
  const preflight=r.request().method()==='OPTIONS';
  return r.fulfill({status:preflight?204:503,headers:{
    'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey,content-type',
    'Access-Control-Allow-Methods':'POST,OPTIONS','Content-Type':'application/json'
  },body:preflight?'':'{}'});
});
