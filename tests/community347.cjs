const assert=require('node:assert/strict');
module.exports=async function checkCommunity(page,fit){
  const path='**/rest/v1/rpc/academy_watch*';
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'authorization,apikey,content-type'};
  let ply,finished;
  const mock=route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
    const {board_key}=route.request().postDataJSON();
    const game={key:'a'.repeat(64),white:'TestFriend',black:'OtherPlayer',seconds:300,inc:3,
      rated:true,whiteMs:288000,blackMs:280000,ply};
    const games=board_key?(finished?[]:[{...game,moves:['e2e4','e7e5','g1f3','b8c6'].slice(0,ply)}]):
      [game,{...game,key:'b'.repeat(64),white:'Another',black:'Else',seconds:600,inc:0,rated:false}];
    return route.fulfill({headers,json:{games,count:games.length}});
  };
  const people='**/rest/v1/rpc/academy_chat113*';
  const person=route=>{
    const req=route.request();
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(req.postDataJSON().op!=='person')return route.fallback();
    return route.fulfill({headers,json:{handle:'TestFriend',status:'playing',game:'a'.repeat(64)}});
  };
  await page.route(people,person);
  await page.route(path,mock);
  const board=()=>page.locator('#watchBoard').getAttribute('aria-label');
  try{
    for(const [width,height] of [[390,844],[844,390],[1440,900]]){
      ply=3;finished=false;
      await page.setViewportSize({width,height});
      await page.evaluate(()=>page('circle'));
      if(width===390){
        await page.locator('#circle .friend266 .actions266 summary').click();
        await page.locator('#circle').getByText('Watch public game',{exact:true}).click();
        await page.waitForSelector('#watchHistory [data-ply="3"]');
        await page.click('#watchBack');
      }else await page.locator('#circle .community347').getByText('Live games').click();
      const cards=page.locator('#watchList button');
      await cards.nth(1).waitFor();
      await fit('Public games '+width);
      await page.fill('#watchFind347','tESTf');
      assert.equal(await cards.count(),1);
      await page.selectOption('#watchType347','Casual');
      assert.equal(await cards.count(),0);
      await page.selectOption('#watchType347','Rated');
      await page.selectOption('#watchPace347','Blitz');
      await cards.click();
      await page.waitForSelector('#watchHistory [data-ply="3"]');
      assert.match(await board(),/f3 white knight/);
      assert.equal(await page.locator('#watchBoard button').count(),0);
      await page.click('#watchPrev347');
      assert.match(await board(),/g1 white knight/);
      assert.equal(await page.textContent('#watchTopTime'),'Replay');
      ply=4;
      await page.click('#watchRefresh');
      await page.waitForSelector('#watchHistory [data-ply="4"]');
      assert.match(await board(),/g1 white knight/);
      await page.click('#watchFlip');
      await fit('Replay '+width);
      await page.click('#watchLive347');
      assert.match(await board(),/c6 black knight/);
      assert.match(await board(),/f3 white knight/);
      await page.click('#watchHistory [data-ply="1"]');
      await page.click('#watchNext347');
      assert.match(await board(),/e5 black pawn/);
      finished=true;
      await page.click('#watchRefresh');
      await page.getByText('This game is no longer live. Choose another game.').waitFor();
      assert.ok(await page.locator('#watchMatch').isHidden());
      await page.click('#watchBack');
      await cards.first().waitFor();
      await page.evaluate(()=>page('home'));
    }
    console.log('PASS Community live games, filters, replay during updates and ended games');
  }finally{
    await page.unroute(path,mock);
    await page.unroute(people,person);
  }
};
