// Guest-only spectator protocol. No match, account, or network access is needed.
const assert = require("node:assert/strict");

module.exports = async function spectate98(browser,baseURL,width) {
  const base = new URL(baseURL);
  assert.ok(base.protocol==="http:" && ["localhost","127.0.0.1","[::1]"].includes(base.hostname),
    "Use only the local test server for spectator checks");
  const ctx = await browser.newContext({viewport:{width,height:width<721?844:900},
    hasTouch:width<721,reducedMotion:"reduce",locale:"en-US",serviceWorkers:"block"});
  const matches = [
    {key:"a03173ab-72f0-4b40-992a-000000000001",white:"QueenLake",black:"QuietKnight",
      whiteRegion:"US",blackRegion:"CA",seconds:300,inc:3,rated:true,ply:3},
    {key:"a03173ab-72f0-4b40-992a-000000000002",white:"FastFile",black:"BlueBishop",
      whiteRegion:"GB",blackRegion:"FR",seconds:600,inc:0,rated:false,ply:2}
  ];
  const moves=["e2e4","e7e5","g1f3","b8c6","f1c4"];
  let phase="list",ply=3,offline=false,finished=false;
  const requests=[], errors=[];
  const headers={"access-control-allow-origin":base.origin,
    "access-control-allow-methods":"GET,POST,OPTIONS",
    "access-control-allow-headers":"authorization,apikey,content-type",
    "content-type":"application/json","cache-control":"no-store"};
  try {
    await ctx.routeWebSocket(/.*/,socket=>socket.close());
    await ctx.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===base.origin && ["GET","HEAD"].includes(req.method()))return route.continue();
      if(url.protocol!=="https:" || !url.hostname.endsWith(".supabase.co"))return route.abort();
      if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
      const reply=(data,status=200)=>route.fulfill({status,headers,body:JSON.stringify(data)});
      if(url.pathname==="/auth/v1/settings")return reply({external:{}});
      if(url.pathname!=="/rest/v1/rpc/academy_watch")return route.abort();
      try {
        const body=req.postDataJSON();
        requests.push(body);
        assert.equal(req.method(),"POST");
        assert.ok(req.headers().apikey,"Missing public API key");
        assert.equal(req.headers().authorization,undefined,"Guest requested the board with member credentials");
        assert.deepEqual(Object.keys(body).sort(),["board_key","page_no"]);
        assert.equal(body.page_no,0);
        const count=finished?1:2;
        if(body.board_key===null)return reply({count,games:finished?[matches[1]]:[{...matches[0],ply},matches[1]]});
        assert.equal(body.board_key,matches[0].key,"Selected game key did not reach the spectator request");
        if(offline)return reply({error:"Temporary outage"},503);
        return reply({count,games:finished?[]:[{...matches[0],ply,moves:moves.slice(0,ply),
          whiteMs:ply===5?276000:288000,blackMs:ply===3?285000:281000}]});
      } catch(err) {
        errors.push(err.message);
        return reply({error:"Unexpected spectator request"},400);
      }
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror",e=>errors.push(e.stack||e.message));
    const el=s=>page.locator(s);
    const see=async (s,hasText)=>el(s).filter({hasText}).first().waitFor({state:"visible"});
    const verifyFit=async()=>{
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert.ok(overflow<=2,"Spectator "+phase+" overflows by "+overflow+"px");
    };
    const refresh=()=>el("#watchRefresh").click();
    const corner=()=>el("#watchBoard > .sq").first().locator(".coord").textContent();
    const card=el('#watchList button[data-board="'+matches[0].key+'"]');
    await page.goto(baseURL+"?go=watch",{waitUntil:"domcontentloaded"});
    await see("#watchStatus",/2 public games/);
    assert.equal(await el("#watchList button").count(),2);
    assert.equal(await page.evaluate(()=>window.academyLocalProfile),"guest");
    assert.match(await card.innerText(),/Rated.*5 min \+ 3 sec/);
    assert.match(await card.innerText(),/QueenLake\s+vs\s+QuietKnight/);
    assert.match(await card.innerText(),/Move 2 .* Black to move/);
    assert.equal(await card.locator(".flag80").count(),2);
    assert.match(await el("#watchList button").last().innerText(),/Casual/);
    await verifyFit();

    phase="open and flip";
    await card.click();
    await see("#watchStatus",/Black to move.*Watching only/);
    await see("#watchHistory",/1\. e4 e5 2\. Nf3/);
    assert.equal(await el("#watchBoard > .sq").count(),64);
    assert.equal(await el("#watchBoard button").count(),0,"Spectators must not have move controls");
    assert.match(await el("#watchBoard").getAttribute("aria-label"),/f3 white knight/);
    assert.equal(await corner(),"a8");
    assert.match(await el("#watchTop").innerText(),/Black.*QuietKnight/);
    assert.match(await el("#watchBottom").innerText(),/White.*QueenLake/);
    assert.equal(await el("#watchBottomTime").innerText(),"4:48");
    await el("#watchFlip").click();
    assert.equal(await corner(),"h1");
    assert.match(await el("#watchBottom").innerText(),/Black.*QuietKnight/);
    assert.equal(await el("#watchTopTime").innerText(),"4:48");
    await verifyFit();

    phase="live spectator updates";
    ply=4;
    // Exercise a real scheduled poll on desktop and the explicit control on mobile.
    if(width<721)await refresh();
    await see("#watchHistory",/Nf3 Nc6/);
    assert.match(await el("#watchStatus").innerText(),/White to move/);
    assert.equal(await corner(),"h1","An incoming move reset board orientation");
    assert.match(await el("#watchBoard").getAttribute("aria-label"),/c6 black knight/);
    assert.deepEqual((await el("#watchBoard .last .coord").allTextContents()).sort(),["b8","c6"]);
    assert.equal(await el("#watchBottomTime").innerText(),"4:41");
    phase="interrupted refresh and recovery";
    offline=true;
    await refresh();
    await see("#watchStatus",/paused.*retry/i);
    assert.match(await el("#watchHistory").innerText(),/Nf3 Nc6/);
    offline=false;
    ply=5;
    await refresh();
    await see("#watchHistory",/3\. Bc4/);
    assert.match(await el("#watchBoard").getAttribute("aria-label"),/c4 white bishop/);
    assert.equal(await el("#watchTopTime").innerText(),"4:36");
    phase="back to list and finished game";
    await el("#watchBack").click();
    await see("#watchList button",/Move 3 .* Black to move/);
    assert.ok(await el("#watchMatch").isHidden());
    await card.click();
    await see("#watchStatus",/Watching only/);
    assert.equal(await corner(),"a8");
    finished=true;
    await refresh();
    await see("#watchStatus",/no longer live/);
    assert.ok(await el("#watchMatch").isHidden());
    assert.ok(await el("#watchFlip").isHidden());
    await el("#watchBack").click();
    await see("#watchStatus",/1 public game in progress/);
    assert.equal(await el("#watchList button").count(),1);
    assert.match(await el("#watchList").innerText(),/FastFile/);
    assert.equal(requests.at(-1)?.board_key,null);
    assert.deepEqual(errors,[]);
    console.log("OK guest spectator",width,requests.length,"fixture requests");
  } catch(err) {
    const board=await ctx.pages()[0]?.locator("#watch").innerText({timeout:1500}).catch(()=>"unavailable");
    console.error("Spectator fixture failed",{phase,width,requests,errors,board:board?.slice(0,450)});
    throw err;
  } finally {await ctx.close()}
};
