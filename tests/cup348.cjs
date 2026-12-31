const assert=require('node:assert/strict');
module.exports=async (page,fit,owner)=>{
  const path='**/rest/v1/rpc/academy_cup348*';
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'authorization,apikey,content-type'};
  let joined=false,eligible=true,alias=null,failed=false,done=false;
  const mock=route=>{
    const req=route.request();
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const {op,args}=req.postDataJSON();
    assert.equal(args.owner,owner);
    assert.ok(['read','join','withdraw'].includes(op));
    if(failed)return route.fulfill({status:503,headers,json:{}});
    const week='2026-12-28';
    if(op!=='read')assert.equal(args.week,week);
    if(op==='join'){joined=true;alias='Knight ABCDEF123456'}
    if(op==='withdraw')joined=false;
    const mine=joined?{alias,games:done?10:2,rank:1,points:done?19:3}:null;
    const leaders=mine?[mine,{alias:'Knight ABCDEF020202',games:2,rank:2,points:2}]:[];
    return route.fulfill({headers,json:{week,ends:new Date(Date.now()+3600000).toISOString(),eligible,joined,alias,mine,leaders}});
  };
  await page.route(path,mock);
  const club=page.locator('#club346'),panel=club.locator('.cup348');
  const control=name=>panel.getByRole('button',{name,exact:true});
  const enter=async()=>{
    await page.locator('#clubEntry346').click();
    await club.locator('[data-cup348]').click();
  };
  try{
    for(const [width,height] of [[320,568],[844,390],[1440,900],[390,844]]){
      await page.setViewportSize({width,height});
      joined=false;alias=null;eligible=false;
      await enter();
      await panel.getByText(/requires verified adult/).waitFor();
      assert.equal(await control('Join Weekly Cup').count(),0);
      eligible=true;failed=true;
      await control('Refresh').click();
      await panel.getByText(/Standings unavailable/).waitFor();
      failed=false;
      await control('Refresh').click();
      await control('Join Weekly Cup').click();
      await panel.locator('.mine348').waitFor();
      assert.match(await panel.innerText(),/2 of 10 games/);
      await fit('Cup '+width);
      assert.ok(await club.evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().height<=innerHeight+1));
      await control('Hide my result').click();
      await control('Show my result').click();
      await control('Play rated 5+3').waitFor();
      done=true;
      await control('Refresh').click();
      await panel.getByText(/All ten games counted/).waitFor();
      assert.equal(await control('Play rated 5+3').count(),0);
      done=false;
      await control('← Lobby').click();
      await club.locator('[data-close]').click();
      await club.waitFor({state:'detached'});
    }
    await enter();
    const queued=page.waitForRequest(req=>req.method()==='POST'&&req.url().includes('/academy-public')&&req.postDataJSON().op==='queue');
    await control('Play rated 5+3').click();
    const request=(await queued).postDataJSON();
    assert.deepEqual([request.seconds,request.inc,request.rated],[300,3,true]);
    await page.evaluate(()=>window.page('home'));
    await page.locator('#home:not(.hidden)').waitFor();
    console.log('PASS weekly cup eligibility, recovery, entry, standings, withdrawal, cap and rated 5+3');
  }finally{await page.unroute(path,mock)}
};
