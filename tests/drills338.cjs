const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

// Exercise the shipped bundles. No account, live lobby or external request is needed.
module.exports = async function drills(browser) {
  const origin = 'https://academy.test';
  const ctx = await browser.newContext({serviceWorkers:'block',hasTouch:true,viewport:{width:390,height:844}});
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const dialog = page.locator('#drill338');
  const square = name => dialog.locator('[data-square="'+name+'"]');
  const action = name => dialog.getByRole('button',{name,exact:true});
  const text = selector => dialog.locator(selector).innerText();
  const move = async lan => {
    await square(lan.slice(0,2)).tap();
    await square(lan.slice(2)).tap();
  };
  let loads=0, engines=0;
  try {
    await ctx.route('**/*',async r=>{
      const u=new URL(r.request().url());
      if(u.origin!==origin)return r.abort();
      if(u.pathname==='/member-fixture')return r.fulfill({contentType:'text/html',body:
        '<!doctype html><html lang="en"><title>Drill test</title><section id="double97"></section><div id="lab"></div></html>'});
      if(u.pathname==='/quick/drills338.js')loads++;
      if(u.pathname.endsWith('.wasm'))engines++;
      const file=path.resolve('.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
      if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.abort();
      return r.fulfill({path:file});
    });
    await require('./quick337.cjs').offlineLobby(page);
    await page.goto(origin+'/');
    await page.locator('#puzzle').tap();
    const daily=await page.locator('#board').innerHTML();
    assert.equal(loads,0);
    const open=page.getByRole('button',{name:'One Piece Apart',exact:true});
    await open.tap();
    await dialog.waitFor();
    assert.equal(await dialog.locator('button[data-square]').count(),64);
    for(const [width,height] of [[320,568],[390,844],[768,1024],[1440,900]]){
      await page.setViewportSize({width,height});
      const board=await dialog.locator('.d-board').boundingBox();
      assert.ok(board.width>=300 && Math.abs(board.width-board.height)<1 && board.x>=0 && board.x+board.width<=width,JSON.stringify(board));
      assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
      if(process.env.DRILL_PREVIEW)await page.screenshot({path:process.env.DRILL_PREVIEW+'/'+width+'.png'});
    }
    await square('f6').focus();
    await page.keyboard.press('Enter');
    assert.equal(await square('f6').getAttribute('aria-pressed'),'true');
    await page.keyboard.press('Escape');
    assert.equal(await square('f6').getAttribute('aria-pressed'),'false');
    await square('f6').dragTo(square('h6'));
    assert.match(await text('.d-note'),/Rh6#/);
    await action('Find the escape').click();
    assert.equal(await dialog.locator('[data-square]').first().getAttribute('data-square'),'h1');
    await move('h8g8');
    await action('Find the new mate').click();
    await move('f6h6');
    assert.match(await text('.d-note'),/allows Kg8/);
    assert.equal(await square('f6').getAttribute('data-piece'),'wr');
    await move('f6f8');
    assert.match(await text('.d-note'),/2 of 3/);
    await action('A · Rh6#').click();
    assert.equal(await square('g4').getAttribute('data-piece'),'wq');
    await action('Escape · Kg8').click();
    assert.equal(await square('g8').getAttribute('data-piece'),'bk');
    await action('Next pair').click();
    await action('Hint').click();
    assert.match(await text('.d-note'),/queen on f2/);
    await action('Show move').click();
    await action('Find the escape').click();
    await move('e3c2');
    await action('Find the new mate').click();
    await move('f2e1');
    assert.match(await text('.d-note'),/2 of 3/);
    await action('Close').click();
    assert.equal(await dialog.count(),0);
    assert.equal(await page.locator('#board').innerHTML(), daily);
    assert.equal(engines,0);
    await page.setViewportSize({width:390,height:844});
    await page.locator('.study-links [data-review]').tap();
    await page.locator('#sample').tap();
    await page.locator('#switchback338 button').tap();
    await dialog.waitFor({timeout:30000});
    assert.match(await text('h2'),/Find the reply/);
    assert.doesNotMatch(await page.locator('#message').innerText(),/suggests/);
    assert.equal(engines,1);
    await action('Show move').tap();
    await action('Rewind').tap();
    await action('Show move').tap();
    assert.match(await text('.d-note'),/0 of 2/);
    assert.match(await text('#drillTask338'),/Stockfish preferred/);
    assert.equal(engines,1);
    await action('Close').tap();
    await page.locator('#extras').getByText('Show move').tap();
    assert.match(await page.locator('#message').innerText(),/Stockfish 19 suggests/);
    // Mount the real member entry modules against a synthetic completed review.
    await page.goto(origin+'/member-fixture');
    await page.evaluate(async()=>{
      window.academyPiece=()=>document.createElement('span');
      await import('/double97.js');
      const {mountTrainer}=await import('/trainer.js');
      const row={fen:'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2',
        played:'g2g4',bestU:'e2e4',refutation:'d8h4',side:'w',label:'Blunder',needsReview:true,before:0,after:-99};
      mountTrainer(document.querySelector('#lab'),{rows:[row],side:'w'});
    });
    await page.locator('.dtTwins').tap();
    await dialog.waitFor();
    await page.evaluate(()=>window.dispatchEvent(new Event('liveStart')));
    assert.equal(await dialog.count(),0);
    const launch=page.locator('#lab').getByRole('button',{name:'Switchback',exact:true});
    await page.evaluate(()=>{window.inMatch=true});
    await launch.tap();
    assert.equal(await dialog.count(),0);
    await page.evaluate(()=>{window.inMatch=false});
    await launch.tap();
    await move('d8h4');
    await action('Rewind').tap();
    assert.equal(await square('g2').getAttribute('data-piece'),'wp');
    await move('e2e4');
    assert.match(await text('.d-note'),/2 of 2/);
    assert.match(await text('#drillTask338'),/no longer mates/);
    await action('Finish').tap();
    assert.equal(await dialog.count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS One Piece Apart, blind Switchback, live interruption, member launch and scoring');
  } finally { await ctx.close(); }
};
