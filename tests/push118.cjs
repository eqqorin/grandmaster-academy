// Local browser suite. No external services, browser permissions or deliveries.
const assert=require("node:assert/strict");

module.exports=async function push118(browser,baseURL,width){
  const origin=new URL(baseURL).origin;
  assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin));
  const ctx=await browser.newContext({
    viewport:{width,height:width<700?844:900},locale:"en-US",serviceWorkers:"block",
    timezoneId:"America/Los_Angeles",reducedMotion:"reduce"
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await ctx.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    const script=body=>route.fulfill({contentType:"text/javascript",body});
    if(url.pathname==="/bindings218.js")return script(require("node:fs").readFileSync("bindings218.js","utf8"));
    if(url.pathname==="/account.js")return script("export const signedIn=()=>window.member;");
    if(url.pathname==="/gallery.js")return script("export const rpc=window.api;");
    if(url.pathname==="/fixture118")return route.fulfill({contentType:"text/html",body:`
      <!doctype html><html><head>
      <meta charset="utf-8"><link rel="stylesheet" href="/base122.css">
      <link rel="stylesheet" href="/academy122.css"><link rel="stylesheet" href="/community122.css">
      <link rel="stylesheet" href="/features123.css"><link rel="stylesheet" href="/studio184.css"><link rel="stylesheet" href="/access202.css"></head>
      <body class="member94" data-ui="dark"><button id="pushAccount118">Device</button>
      <button id="pushOpen118">Alerts</button><details id="adminPanel" open>
      <summary>Admin</summary><button id="broadcast118">Announcement</button></details>
      <dialog id="push118" class="shell115"></dialog>
      <button id="activityBell">Bell</button><dialog id="activityPanel">
      <details id="activityPrefs"><summary>Alerts</summary><input type="checkbox" id="found85"></details></dialog>
      <script type="module" src="/push118.js"></script></body></html>`});
    if(/^\/(push118\.js|[a-zA-Z0-9-]+\.css)$/.test(url.pathname))
      return route.continue();
    return route.abort();
  });
  await page.addInitScript(()=>{
    const view=location.search.slice(1);
    window.member=true;
    window.academyLocalProfile="11111111-2222-4333-8444-555555555555";
    window.metrics={prompts:0,subscriptions:0,removed:0,calls:[],messages:[],device:null,admin:false};
    const log=window.metrics;
    if(view==="ios"){
      Object.defineProperty(navigator,"userAgent",{value:"iPhone"});
      Object.defineProperty(navigator,"standalone",{value:false});
    }
    const endpoint="https://example.invalid/mock/123";
    const sub={endpoint,toJSON:()=>({endpoint,keys:{p256dh:"fixture",auth:"fixture"}}),
      unsubscribe:async()=>{log.removed++;log.sub=null;return true}};
    const worker={postMessage:m=>log.messages.push(m)};
    const reg={active:worker,pushManager:{
      getSubscription:async()=>log.sub||null,
      subscribe:async options=>{
        if(options.applicationServerKey.byteLength!==65||!options.userVisibleOnly)throw Error("Invalid key");
        log.subscriptions++;return log.sub=sub;
      }
    }};
    Object.defineProperty(navigator,"serviceWorker",{value:{
      controller:worker,ready:Promise.resolve(reg),getRegistration:async()=>reg
    }});
    Object.defineProperty(window,"PushManager",{value:view==="unsupported"?undefined:class{}});
    Object.defineProperty(window,"Notification",{value:{
      permission:view==="denied"?"denied":"default",
      requestPermission:async()=>{log.prompts++;return Notification.permission="granted"}
    }});
    if(view==="resume"||view==="switch"){
      Notification.permission="granted";
      log.sub=sub;
      log.device={id:"d444f07b-af22-4816-aa29-100beeeae861",topics:["friend"],quiet:false,start:"22:00",end:"08:00",zone:"UTC"};
      localStorage.setItem("gm-push-device118",JSON.stringify({
        device:log.device.id,owner:view==="resume"?window.academyLocalProfile:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
      }));
    }
    window.api=async(name,{op,payload})=>{
      if(name!=="academy_push118")throw Error(name);
      log.calls.push({op,payload});
      if(op==="broadcast"){
        if(!log.admin||!payload.confirm)throw Error("Not authorized");
        if(log.cooldown)return {error:"cooldown"};
        if(log.failOnce){log.failOnce=false;throw Error("Interrupted")}
        return {queued:3};
      }
      if(op==="disable"){log.device=null;return {disabled:true}}
      if(op==="save"){
        if(payload.subscription.endpoint!==endpoint)throw Error("wrong subscription");
        log.device={...payload,id:"d444f07b-af22-4816-aa29-100beeeae861"};
      }
      if(!["settings","save"].includes(op))throw Error("unknown op");
      const key=btoa(String.fromCharCode(4)+"x".repeat(64)).replace(/=+$/,"");
      return {key,device:log.device,admin:log.admin,audience:log.admin?3:0};
    };
  });
  const boot=async(mode="")=>{
    await page.goto(origin+"/fixture118?"+mode);
    await page.evaluate(()=>window.dispatchEvent(new Event("academyReady")));
  };
  const dialog=page.locator("#push118");
  const button=name=>dialog.getByRole("button",{name,exact:true});
  const state=()=>page.evaluate(()=>JSON.parse(JSON.stringify(window.metrics)));
  const fits=async()=>assert.ok(await dialog.evaluate(n=>n.scrollWidth<=n.clientWidth+1&&
    n.getBoundingClientRect().right<=innerWidth+1),"Notification settings overflow");
  const close=async()=>{await button("Close notifications").click();await dialog.waitFor({state:"hidden"})};
  try{
    await boot();
    assert.equal((await state()).calls.length,0);
    await page.click("#pushAccount118");
    const enable=button("Enable on this device");
    await enable.waitFor();
    assert.equal(await dialog.locator("input:checked").count(),0);
    assert.equal(await dialog.locator("#push118-ticket").count(),0);
    assert.equal(await dialog.locator("#push118-youtube").count(),0);
    assert.equal(await dialog.locator(".choices118 input").count(),9);
    assert.equal(await dialog.locator("#push118-dm").count(),0);
    await enable.click();
    assert.equal((await state()).prompts,0);
    await page.check("#push118-friend");
    await page.check("#quiet118");
    const times=dialog.locator("input[type=time]");
    await times.last().fill("22:00");
    await enable.click();
    assert.equal((await state()).prompts,0);
    await times.last().fill("08:00");
    await fits();
    await enable.click();
    await button("Save changes").waitFor();
    let data=await state();
    assert.equal(data.prompts,1);
    assert.equal(data.subscriptions,1);
    assert.deepEqual(data.device.topics,["friend"]);
    assert.equal(data.device.zone,"America/Los_Angeles");
    assert.equal(data.device.start,"22:00");
    assert.equal(data.device.end,"08:00");
    assert.equal(data.device.quiet,true);
    assert.equal(data.messages.at(-1).device,data.device.id);
    assert.deepEqual(data.messages.at(-1).topics,["friend"]);
    await close();
    // An existing subscriber must be able to turn off the archived topic.
    await page.evaluate(()=>metrics.device.topics.push("youtube","dm"));
    await page.click("#pushOpen118");
    await button("Save changes").waitFor();
    assert.ok(await page.isChecked("#push118-friend"));
    assert.ok(await page.isChecked("#push118-youtube"));
    await page.uncheck("#push118-youtube");
    await page.check("#push118-turn");
    await button("Save changes").click();
    await dialog.getByText("Saved on this device.").waitFor();
    assert.equal((await state()).prompts,1);
    assert.ok(!(await state()).device.topics.includes("youtube"));
    assert.ok(!(await state()).device.topics.includes("dm"));
    await button("Turn off").click();
    await enable.waitFor();
    data=await state();
    assert.equal(data.device,null);
    assert.equal(data.removed,1);
    assert.equal(data.messages.at(-1).owner,null);
    await close();

    await page.evaluate(async()=>{
      metrics.admin=true;metrics.failOnce=true;
      const {bindFeatures}=await import("/bindings218.js");
      bindFeatures(document.getElementById("adminPanel"));
    });
    await page.click("#broadcast118");
    await dialog.locator("input").fill("Puzzle day");
    await dialog.locator("textarea").fill("Find the <b>best move</b>.");
    await button("Preview announcement").click();
    assert.match(await dialog.locator(".preview118").innerText(),/<b>best move<\/b>/);
    assert.equal(await dialog.locator(".preview118 b").count(),0);
    await fits();
    const queue=button("Queue announcement");
    page.once("dialog",d=>d.dismiss());
    await queue.click();
    assert.ok(!(await state()).calls.some(c=>c.op==="broadcast"));
    page.once("dialog",d=>d.accept());
    await queue.click();
    await dialog.getByText(/Couldn’t confirm/).waitFor();
    page.once("dialog",d=>d.accept());
    await queue.click();
    await dialog.getByText(/Queued for 3/).waitFor();
    const sent=(await state()).calls.filter(c=>c.op==="broadcast");
    assert.equal(sent.length,2);
    assert.equal(sent[0].payload.nonce,sent[1].payload.nonce);
    await close();
    await page.evaluate(()=>{metrics.cooldown=true});
    await page.click("#broadcast118");
    await dialog.locator("input").fill("Quick reminder");
    await dialog.locator("textarea").fill("Today’s event");
    await button("Preview announcement").click();
    page.once("dialog",d=>d.accept());
    await queue.click();
    await dialog.getByText(/Only one is allowed per hour/).waitFor();
    await close();
    await page.click("#pushAccount118");
    await page.check("#push118-ticket");
    assert.equal(await dialog.locator(".choices118 input").count(),11);
    assert.equal(await dialog.locator("#push118-dm").count(),0);
    assert.equal(await dialog.locator("#push118-registration").count(),1);
    assert.equal(await dialog.locator("#push118-test,#push118-application,#push118-chest,#push118-streak,#push118-overtaken").count(),0);
    await enable.click();
    await button("Save changes").waitFor();
    assert.equal((await state()).messages.at(-1).admin,true);
    await page.evaluate(()=>window.academyPushLogout118());
    assert.equal((await state()).messages.at(-1).device,null);
    assert.equal((await state()).removed,2);
    await dialog.waitFor({state:"hidden"});

    await boot("resume");
    await page.waitForFunction(()=>metrics.messages.some(m=>m.device===metrics.device.id));
    assert.equal((await state()).prompts,0);
    await page.evaluate(()=>{window.member=false;return window.academyPushLogout118(false)});
    assert.equal((await state()).messages.at(-1).device,null);
    assert.equal((await state()).removed,1);
    assert.deepEqual((await state()).calls.map(c=>c.op),["settings"]);
    await boot("switch");
    await page.waitForFunction(()=>metrics.removed===1);
    assert.equal((await state()).messages.at(-1).owner,null);
    assert.equal((await state()).calls.length,0);
    assert.equal(await page.evaluate(()=>localStorage.getItem("gm-push-device118")),null);
    for(const [mode,copy] of [["ios","Home Screen"],["denied","Notifications blocked"],["unsupported","unavailable"]]){
      await boot(mode);
      await page.click("#pushAccount118");
      await dialog.getByRole("heading",{name:new RegExp(copy)}).waitFor();
      assert.equal((await state()).prompts,0);
      assert.equal((await state()).calls.length,0);
      await fits();
    }
    assert.deepEqual(errors,[]);
    console.log("Push opt-in, quiet hours, simulated announcement, logout and fallback states passed",width);
  }finally{await ctx.close()}
};

