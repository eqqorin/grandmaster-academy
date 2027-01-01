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
  // Test inside the full member shell, whose generic button/header rules
  // do not load in the standalone practice fixture.
  await page.evaluate(()=>window.academyViews.getElementById('bots78').click());
  const room=page.getByRole('main',{name:'Crownforge'});
  await room.waitFor();
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await board.isVisible(),false,'Dashboard hidden throughout practice');
  assert.equal(await header.isVisible(),false,'Practice has its own page header');
  await room.locator('[data-start]').click();
  assert.ok(await room.locator('#coach7-title').isVisible(),'Crownforge title visible on Home');
  const bounds=await room.locator('.squares7').boundingBox();
  assert.ok(bounds.width>=(width===390?360:600) && bounds.y+bounds.height<=height+1);
  const cells=await room.locator('.squares7 button[data-square]').evaluateAll(buttons=>
    buttons.map(b=>[b.dataset.square,getComputedStyle(b).backgroundColor,getComputedStyle(b).borderTopLeftRadius]));
  assert.equal(cells.length,64);
  for(const [sq,fill,radius] of cells){
    const dark=('abcdefgh'.indexOf(sq[0])+Number(sq[1]))%2;
    assert.equal(fill,dark?'rgb(88, 123, 103)':'rgb(245, 236, 216)',sq+' board color');
    assert.equal(radius,'0px',sq+' corners');
  }
  await room.locator('[data-square=e2]').click();
  assert.ok(await room.locator('[data-square=e4].dest').isVisible(),'Legal destination shown');
  await room.locator('[data-close]').click();
  await room.waitFor({state:'detached'});
  const welcome=page.locator('.top78 .welcome206');
  assert.ok(await welcome.isVisible(),'Visible welcome');
  assert.match(await welcome.evaluate(n=>getComputedStyle(n).fontFamily),/GM268Serif/);
  assert.equal(await header.evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(13, 13, 12)');
  assert.ok(await start.isVisible(),'Find opponent control visible');
  await require('./footer270.cjs')(page,'Home '+width+'px');
  await page.locator('.stats269 .count269').waitFor({state:'visible',timeout:6000});
  const stats=await page.locator('.stats269').evaluate(row=>{
    const rects=[...row.children].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());
    const last=row.querySelector('.count269');
    return {
      icons:row.querySelector('#streak78 .icon78')?.getClientRects().length||0,
      text:last.innerText,
      gaps:rects.slice(1).map((r,i)=>r.left-rects[i].right),
      inset:last.querySelector('span').getBoundingClientRect().left-last.getBoundingClientRect().left,
      fits:rects.every(r=>r.left>=0&&r.right<=innerWidth&&Math.abs(r.top-rects[0].top)<2)
    };
  });
  console.log('Member stat spacing',width,JSON.stringify(stats));
  assert.equal(stats.icons,0,'One streak icon');
  assert.match(stats.text,/7.*online/);
  assert.equal(stats.gaps.length,2);
  assert.ok(stats.fits&&stats.gaps.every(gap=>gap>=(width>900?22:10)), 'Separate streak, rating and online status');
  assert.ok(stats.inset>=11,'Dot and label spacing');
  assert.equal(await page.locator('#liveCounts98').isVisible(),false,'No duplicate summary above footer');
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
    // Legal race to b7. Every promotion must be reversible without matchmaking.
    const move=async(a,b)=>{await square(a).press('Enter');await square(b).press('Enter')};
    for(const m of ['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2'])
      await move(m.slice(0,2),m.slice(2));
    const before=await board.getAttribute('data-fen');
    const dialog=page.locator('#promotion269');
    for(const name of ['Escape','Cancel','Knight','Bishop','Rook','Queen']){
      await move('b7','a8');
      await dialog.waitFor();
      assert.ok(await dialog.evaluate(d=>d.getBoundingClientRect().width<=innerWidth));
      if(name==='Escape')await page.keyboard.press(name);
      else await dialog.getByRole('button',{name,exact:true}).click();
      await dialog.waitFor({state:'detached'});
      if(!['Cancel','Escape'].includes(name)){
        assert.equal(await square('a8').getAttribute('aria-label'),'a8 white '+name.toLowerCase());
        await page.locator('#undo269').click();
      }
      assert.equal(await board.getAttribute('data-fen'),before);
    }
    await page.locator('#reset269').click();
    assert.ok(await square('e2').evaluate(el=>document.activeElement===el));
    assert.equal(await piece('a2').count(),1);
    assert.ok(await page.locator('#scratch269').isHidden());
    assert.deepEqual(queue,[],'Mode and analysis controls must not start or play a match');
  } finally {
    page.off('request',record);
  }
  console.log('PASS 269 signed-in identity, header, board, undo and mode controls at',width);
};
