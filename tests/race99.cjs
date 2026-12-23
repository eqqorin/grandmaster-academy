const assert=require("node:assert/strict");
const rows=require("../assets/problems.json");
module.exports=async function race99(browser,baseURL,width){
  const origin=new URL(baseURL).origin,mobile=width<600;
  assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
  const ctx=await browser.newContext({viewport:{width,height:mobile?844:900},hasTouch:mobile,
    isMobile:mobile,reducedMotion:"reduce",locale:"en-US",serviceWorkers:"block"});
  // This route is member-only now. Use the same verified synthetic membership
  // boundary as the platform release suite instead of silently bypassing login.
  const user={id:"00000000-0000-4100-8100-000000000199",email:"race-fixture@example.invalid",email_confirmed_at:new Date().toISOString()};
  await ctx.addInitScript(user=>{
    sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify({access_token:"race-fixture-token",refresh_token:"fixture",expires_at:Date.now()/1000+3600,user}));
    localStorage.setItem("gm84:"+user.id+":intro","false");
  },user);
  await ctx.routeWebSocket(/.*/,ws=>ws.close());
  await ctx.route("**/*",async r=>{
    const request=r.request(),url=new URL(request.url());
    if(url.origin===origin)return r.continue();
    if(!url.hostname.endsWith(".supabase.co"))return r.abort();
    const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS,PATCH"};
    if(request.method()==="OPTIONS")return r.fulfill({status:204,headers});
    const json=url.pathname==="/auth/v1/user"?user:url.pathname.endsWith("academy_membership")?{verified:true,handle:"RaceFixture"}:[];
    return r.fulfill({json,headers});
  });
  const page=await ctx.newPage(),errors=[];
  page.setDefaultTimeout(9000);
  page.on("pageerror",e=>errors.push(e.message));
  const at=s=>page.locator(s);
  const click=s=>mobile?at(s).tap():at(s).click();
  const go=href=>page.goto(href,{waitUntil:"domcontentloaded"});
  const reveal=async()=>{
    await at("#raceBegin99").waitFor({state:"visible"});
    assert.equal(await at("#raceBoard99, #race99 time").count(),0);
    await click("#raceBegin99");
    const id=await at("#raceBoard99").getAttribute("data-puzzle");
    assert.equal(await at("#raceBoard99 button").count(),64);
    assert.ok(await at("#race99").evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    return rows.find(r=>r[0]===id);
  };
  const solve=async row=>{
    for(let i=0;i<row[2].length;i+=2){
      const u=row[2][i];
      for(const sq of [u.slice(0,2),u.slice(2,4)])await click('#raceBoard99 [data-square="'+sq+'"]');
      if(u[4])await at("#racePromote99 button").filter({hasText:({q:"queen",b:"bishop",n:"knight",r:"rook"})[u[4]]}).click();
    }
    const url=new URL(await at("#raceLink99").inputValue());
    assert.equal(url.origin,origin);
    assert.equal(url.searchParams.get("race").slice(0,5),row[0]);
    return url.href;
  };
  try{
    await go(baseURL+"?go=lab");
    await click("#raceLaunch99");
    await at("#raceLevel99").selectOption("0");
    const start=await reveal();
    assert.ok(start[3]<=1000);
    const invite=await solve(start);
    assert.equal(await at("#raceScores99 strong").count(),1);
    await go(invite);
    assert.match(await at("#raceOptions99").innerText(),/Same starting position/);
    const friend=await reveal();
    assert.equal(start[0],friend[0]);
    const final=await solve(friend);
    assert.equal(await at("#raceScores99 strong").count(),2);
    await go(final);
    await at("#raceScores99").waitFor();
    assert.equal(await at("#raceScores99 strong").count(),2);
    await at("#raceActions99 button").filter({hasText:"Analyze"}).click();
    await at("#pa97board").waitFor({state:"visible"});
    await click("#pa97close");
    await go(baseURL+"?go=lab&race=invalid");
    await at("#race99 button").filter({hasText:"Start a new challenge"}).click();
    await at("#raceLevel99").waitFor({state:"visible"});
    assert.deepEqual(errors,[]);
    console.log("OK timed challenge",width);
  }catch(e){
    console.error("Friend challenge",width,page.url(),(await at("body").innerText()).slice(-650),errors);
    throw e;
  }finally{await ctx.close()}
};
