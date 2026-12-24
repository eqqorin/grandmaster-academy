const assert=require('node:assert/strict');
const fs=require('node:fs');
module.exports=async function study(browser){
  const {lessons,play,extract,plan,nextRecord}=await import('../study243.mjs');
  const {Chess}=await import('../assets/chess.mjs');
  assert.equal(lessons.length,10);
  for(const c of lessons){
    const g=new Chess(c.fen);
    assert.equal(g.isGameOver(),false,c.slug);
    const m=play(g,c.uci);
    assert.ok(m,c.slug);
    if(c.theme==='Mate')assert.ok(g.isCheckmate(),c.slug);
    if(c.theme==='Fork'){
      assert.ok(g.isCheck(),c.slug);
      const rook=g.board().flat().find(p=>p?.type==='r');
      assert.ok(g.attackers(rook.square,m.color).includes(m.to),c.slug);
    }
    if(c.slug==='promotion'){
      assert.deepEqual(g.moves(),['Ka6']);
      g.undo();play(g,'c7c8q');assert.ok(g.isStalemate());
    }
  }
  const c=lessons[2];
  const fixture={side:'w',loss:2,fen:c.fen,bestU:c.uci,played:'e2e3',line:['Re8#'],number:'1.'};
  const {cards}=extract([fixture,fixture,{...fixture,side:'b'}],'w',16);
  assert.equal(cards.length,1);
  assert.equal(cards[0].theme,'Mate');
  assert.equal(plan({cards,progress:{}},800,0)[0].uci,c.uci);
  assert.equal(nextRecord(null,false,0).due,600000);
  const passed=nextRecord(null,true,0);
  assert.equal(nextRecord(passed,true,1).stage,1);
  assert.equal(nextRecord(passed,true,passed.due).stage,2);
  const base='https://academy.test';
  const room=fs.readFileSync('study-room/index.html','utf8');
  assert.equal((room.match(/<a download/g)||[]).length,5);
  assert.equal((room.match(/href="\/study-room\/[\w-]+\/"/g)||[]).length,23);
  for(const width of [320,390,768,1440]){
    const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<800});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    try{
      await page.route('**/*',r=>{
        const u=new URL(r.request().url()),file=u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':'');
        if(u.origin!==base||!/^[\w./-]+$/.test(file)||!fs.existsSync(file))return r.abort();
        return r.fulfill({path:file});
      });
      const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),page.url()+' '+width);
      await page.goto(base+'/study-room/');await fits();
      for(const c of width===390?lessons:[lessons[5]]){
        await page.goto(base+'/lessons/'+c.slug+'/');
        await page.locator('[data-cell="a1"]').waitFor({timeout:5500});
        await fits();
        const from=page.locator('[data-cell="'+c.uci.slice(0,2)+'"]'),to=page.locator('[data-cell="'+c.uci.slice(2,4)+'"]');
        if(width===1440)await from.dragTo(to);
        else{await from.tap();await to.tap()}
        if(c.uci.length===5)await page.getByRole('button',{name:c.uci[4]==='n'?'knight':'rook',exact:true}).click({timeout:3500});
        await page.getByRole('button',{name:c.right,exact:true}).click({timeout:3500});
        assert.ok(await page.getByText('Try again',{exact:true}).isVisible());
        await fits();
      }
      assert.deepEqual(errors,[]);
    }finally{await page.close()}
  }
};