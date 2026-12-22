const assert=require("node:assert/strict");

// Exercise the isolated trainer fixture. Start with an empty cache and use
// the daily puzzle and engine online before checking their offline copies.
module.exports=async function offline(browser,baseURL,width){
  const base=new URL(baseURL);
  assert.equal(base.hostname,"127.0.0.1");
  const context=await browser.newContext({viewport:{width,height:width===390?844:900},locale:"en-US"});
  const errors=[];
  try{
    await context.route("https://**/*",req=>req.abort());
    await context.routeWebSocket(/.*/,socket=>socket.close());
    const tab=await context.newPage();
    tab.setDefaultTimeout(12000);
    tab.on("pageerror",e=>errors.push(e.message));
    tab.on("response",r=>{if(r.url().startsWith(baseURL)&&r.status()>=400)errors.push(r.url()+" "+r.status())});
    const see=selector=>tab.locator(selector).first().waitFor({state:"visible"});
    await tab.goto(baseURL+"?go=home");
    await see("#home #start78");
    await tab.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:30000});
    // The first page may have loaded before the service worker took control.
    // A controlled visit must cache exactly the tools the user has opened.
    await tab.goto(baseURL+"?go=starter97",{waitUntil:"domcontentloaded"});
    await see("#tboard button");
    await tab.evaluate(()=>new Promise((resolve,reject)=>{
      const worker=new Worker("./assets/stockfish.js");
      const timer=setTimeout(()=>done(Error("No engine reply")),15000);
      function done(error){
        clearTimeout(timer);
        worker.terminate();
        if(error)reject(error);
        else resolve();
      }
      worker.onmessage=({data})=>{if(data==="readyok")done();};
      worker.onerror=()=>done(Error("Engine unavailable"));
      worker.postMessage("isready");
    }));
    await tab.goto(baseURL+"puzzle/",{waitUntil:"domcontentloaded"});
    await see("#board button");
    await tab.waitForFunction(async root=>{
      const paths=["assets/stockfish.js","assets/problems.json"];
      return (await Promise.all(paths.map(path=>caches.match(root+path)))).every(Boolean);
    },baseURL);
    await context.setOffline(true);
    await tab.goto(baseURL+"?go=starter97",{waitUntil:"domcontentloaded"});
    await see("#tboard button");
    for(const sq of ["e1","e8"])await tab.locator('#tboard [data-square="'+sq+'"]').click();
    await tab.locator("#tactics [data-previous97] button").click();
    await tab.locator("#pa97engine").click();
    await see("#pa97status strong");
    assert.match(await tab.locator("#pa97status").innerText(),/Re8#/);
    await tab.locator("#pa97close").click();
    await tab.getByRole("button",{name:"Puzzle Lab",exact:true}).click();
    await see("#lab #studyBoard button");
    assert.equal(await tab.locator("#studyBoard button").count(),64);
    await tab.goto(baseURL+"puzzle/",{waitUntil:"domcontentloaded"});
    await see("#board button");
    assert.equal(await tab.locator("#board button").count(),64);
    await context.setOffline(false);
    await tab.goto(baseURL+"?go=lab",{waitUntil:"domcontentloaded"});
    await tab.locator("#mastery97").filter({hasText:/104,213/}).waitFor({state:"visible"});
    assert.deepEqual(errors,[]);
    console.log("Offline starter, Stockfish, lab, daily, reconnection OK",width);
  }finally{await context.close()}
};
