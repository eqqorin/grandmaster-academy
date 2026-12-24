// Reuse workspace140's signed-in Tester fixture and network isolation.
module.exports = async function member269(page, assert) {
  const {width,height}=page.viewportSize();
  const header=page.locator('.academy-install-bar');
  const mode=page.locator('.mode269 #mode232');
  const other=page.locator('.mode269 #mode232 + button');
  const start=page.locator('#start78');
  const board=page.locator('#homePreview184');
  const square=id=>board.locator('[data-square="'+id+'"]');
  const piece=id=>square(id).locator('svg');

  await page.locator('body.gm-member.gm-member-home').waitFor({state:'attached'});
  await page.locator('.top78 #user78').filter({hasText:'Tester'}).waitFor();
  const welcome=page.locator('.top78 .welcome206');
  assert.ok(await welcome.isVisible(),'Visible welcome');
  assert.match(await welcome.evaluate(n=>getComputedStyle(n).fontFamily),/GM268Serif/);
  assert.equal(await header.evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(13, 13, 12)');
  assert.ok(await start.isVisible(),'Find opponent control visible');
  await other.waitFor();
  const initial=await mode.inputValue();
  assert.ok(['casual','rated'].includes(initial));
  const clock=await page.locator('#selection232').innerText();
  const queue=[];
  const record=req=>{
    if(req.method()==='POST' && new URL(req.url()).pathname.endsWith('/academy-public')){
      const op=req.postDataJSON()?.op;
      if(op==='queue'||op==='move')queue.push(op);
    }
  };
  page.on('request',record);
  try {
    for(const next of [initial==='rated'?'casual':'rated',initial]){
      assert.equal((await other.innerText()).trim().toLowerCase(),next);
      await other.click();
      assert.equal(await mode.inputValue(),next);
      assert.equal(await start.textContent(),next==='rated'?'Find rated opponent':'Find opponent');
      assert.equal(await page.locator('#selection232').innerText(),clock);
    }
    await page.evaluate(async()=>{
      await document.fonts.ready;
      window.scrollTo({top:0,behavior:'instant'});
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));
    });
    if(width===390&&height===844&&await page.locator('#dashboard62[data-first124="play"]').count()
      && !(await page.locator('#welcome84').isVisible())){
      const [bar,find,grid,dock]=await Promise.all([header,start,board,page.locator('.royal-bottom')].map(n=>n.boundingBox()));
      console.log('Member home mobile bounds',JSON.stringify({bar,find,grid,dock}));
      assert.ok(find.y>=bar.y+bar.height-1 && find.y+find.height<=grid.y+1,'Find opponent precedes board');
      assert.ok(grid.y+grid.height<=dock.y+1,'Full home board above mobile navigation');
    }
    // A home board move must be local and reversible without leaving the dashboard.
    await piece('e2').waitFor({state:'visible'});
    assert.equal(await piece('e4').count(),0);
    await square('e2').click();
    await square('e4').click();
    await piece('e4').waitFor({state:'visible'});
    assert.equal(await piece('e2').count(),0);
    await page.locator('#undo269').click();
    await piece('e2').waitFor({state:'visible'});
    assert.equal(await piece('e4').count(),0);
    assert.ok(await start.isVisible());
    assert.deepEqual(queue,[],'Mode and analysis controls must not start or play a match');
  } finally {
    page.off('request',record);
  }
  console.log('PASS 269 signed-in identity, header, board, undo and mode controls at',width);
};
