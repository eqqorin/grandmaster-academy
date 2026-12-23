// Exercise the unmodified site. Never point these tests at the component
// server. Retain signed-in gameplay coverage in member98.cjs.
const assert=require("node:assert/strict");
module.exports=async function locked(browser,baseURL,width,offline){
  assert.match(baseURL,/^http:\/\/127\.0\.0\.1:\d+\/$/);
  const ctx=await browser.newContext({
    viewport:{width,height:width<600?844:900},locale:"en-US",reducedMotion:"reduce",
    serviceWorkers:offline?"allow":"block"
  });
  try{
    let authRequests=0;
    await ctx.route("https://**/*",r=>{
      if(r.request().url().endsWith("/auth/v1/settings"))authRequests++;
      return r.abort();
    });
    await ctx.routeWebSocket(/.*/,socket=>socket.close());
    await ctx.addInitScript(()=>{
      window.addEventListener("academyReady",()=>{window.started129=true;});
    });
    const page=await ctx.newPage(),errors=[];
    page.setDefaultTimeout(12000);
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",req=>{
      // Cache installation fetches static bytes. Only script execution by
      // this document would start a practice board.
      if(req.resourceType()==="script"&&/^\/(?:entry|academy|puzzle\/puzzle)\.js$/.test(new URL(req.url()).pathname))
        errors.push("Loaded a game script while signed out: "+req.url());
    });
    const go=path=>page.goto(baseURL+path,{waitUntil:"commit"});
    const see=s=>page.locator(s).first().waitFor({state:"visible"});
    const noGame=async()=>{
      assert.equal(await page.evaluate(()=>window.academyLocalProfile),"guest");
      assert.equal(await page.evaluate(()=>!!window.started129),false,page.url());
      assert.equal(await page.locator("body.locked81:not(.guestStudy90)").count(),1,page.url());
      assert.equal(await page.locator("#studyBoard [data-square],#board [data-square],#tboard [data-square],#puzzle78 [data-square]").count(),0,page.url());
      assert.equal(await page.locator("main, #welcome81, #lounge96, #sheet96, #account, #sync, #coach, #settings, #gameReview").count(),0,page.url());
      assert.deepEqual(errors,[]);
    };
    const login=async()=>{
      await see("#landing86");
      await see("#access90[open]");
      await see("#passwordLogin");
      await see("#playerPassword");
      await noGame();
    };
    const home=async()=>{
      await go("");
      await see("#landing86 #explore90");
      assert.equal(await page.locator("#access90,#credentials").count(),0);
      await page.waitForFunction(()=>document.querySelectorAll("#filmBoard90 [data-at]").length===64);
      assert.equal(await page.locator(".required86 [data-t=prompt]").innerText(),"Sign in to play and train.");
      await noGame();
    };
    const lockedLink=async(path,expected=path)=>{
      await go(path);
      await login();
      assert.equal(page.url(),baseURL+expected,path);
    };
    await home();
    assert.equal(authRequests,0,"The landing page should not fetch sign-in settings");
    assert.deepEqual(await page.evaluate(()=>performance.getEntriesByType("resource")
      .map(row=>new URL(row.name).pathname).filter(path=>/\/(repertoire\.js|chess\.mjs|stockfish\.js|problems\.json)$/.test(path))),[]);
    if(offline){
      await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:30000});
      for (const path of ["assets/chess.mjs","assets/stockfish.js","assets/problems.json"])
        assert.equal(await page.evaluate(async path=>!!await caches.match(new URL(path,location.href)),path),false);
      await ctx.setOffline(true);
      await lockedLink("?go=starter97");
      await lockedLink("puzzle/?id=001KR","?puzzle=001KR");
      await ctx.setOffline(false);
      await lockedLink("?go=lab");
    }else{
      for(const action of ["#explore90",'[data-practice="lab"]',"#choices90 button"]){
        await page.locator("#landing86 "+action).first().click();
        await login();
        await home();
      }
      for(const path of ["?go=home","?go=arena","?go=lab","?go=starter97","?go=paths",
          "?go=gameReview","?go=opening-0-w","?go=double97&pair=2","?go=lab&race=invalid",
          "?go=second97#sc97=YWJj","?lesson=11111111-2222-4333-8444-555555555555",
          "?pick=001KR","?puzzle=001KR"])await lockedLink(path);
      for(const path of ["?go=sprint","?go=youtube&utm_source=youtube"])await lockedLink(path,"?go=lab");
      await lockedLink("puzzle/","?puzzle=");
      await lockedLink("puzzle/index.html?id=001KR","?puzzle=001KR");
      await lockedLink("puzzle/?playtest=1","?puzzle=");
    }
    console.log("Signed-out practice locked",offline?"offline and reconnected":"online",width);
  }finally{await ctx.close();}
};
