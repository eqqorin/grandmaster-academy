// Deterministic, isolated Sprint. No real account, puzzle or score is used.
const assert=require("node:assert/strict");
module.exports=async function sprint124(browser,baseURL,width){
  const origin=new URL(baseURL).origin;
  assert.match(origin,/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:width<721,serviceWorkers:"block"});
  const p=await ctx.newPage(),calls=[],errors=[];
  p.setDefaultTimeout(6500);
  p.on("pageerror",e=>errors.push(e.message));
  const fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const line=["e2e4","e7e5","g1f3"];
  const data={day:"2026-12-21",owner:false,previous:false,cards:[
    {slot:1,state:"ready"},{slot:2,state:"expired",moves:line,fen},{slot:3,state:"ready"}
  ],leaders:[],resetsIn:3650000,bestMs:7000,priorMs:7000};
  try{
    await ctx.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url()),file=url.pathname;
      if(url.origin!==origin)return route.abort();
      const js=body=>route.fulfill({contentType:"text/javascript",body});
      if(file==="/")return route.fulfill({contentType:"text/html",body:`<!DOCTYPE html>
        <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <link rel="stylesheet" href="/youtube106.css"><link rel="stylesheet" href="/sprint124.css">
        <style>.board{display:grid;aspect-ratio:1}.sq{min-width:0;min-height:0;padding:0}.coord{display:none}</style>
        <body><main><div id="dashboard62"><div id="youtubeHome108">
        <button data-youtube106>Open</button><div class="ytFeed108"></div></div></div>
        <dialog id="yt106"><header><button>Close</button></header><article><div class="board yt-board"></div></article></dialog>
        </main><script type="module" src="/sprint-boot.js"></script>`});
      if(file==="/sprint-boot.js")return js(`import "./youtube106.js";
        window.records=[];addEventListener("sprintRecord124",e=>records.push(e.detail.ms));
        dispatchEvent(new Event("academyReady"))`);
      if(file==="/account.js")return js("export const signedIn=()=>true,access=async()=> 'fixture'");
      if(file==="/config.js")return js("export const project=location.origin,publishable='fixture'");
      if(file==="/library-data.js")return js("export const puzzles=async()=>[]");
      if(file==="/training.js")return js("export const shareCard=(title,detail,link)=>{window.card={title,detail,link}}");
      if(file==="/rest/v1/rpc/youtube106"){
        const {op,payload}=req.postDataJSON();
        calls.push(op);
        if(op==="start")data.cards[payload.slot-1]={slot:payload.slot,state:"playing",remaining:12500,fen,moves:[]};
        if(op==="move"&&payload.slot===1)data.cards[0]={slot:1,state:"missed",moves:line,fen};
        if(op==="move"&&payload.slot===3){
          data.cards[2]={slot:3,state:"solved",moves:["e2e4"],fen,ms:5000};
          data.bestMs=5000;data.ranked=31;
          data.leaders=[{place:4,handle:"Fixture",solved:1,total:5000,mine:true}];
        }
        return route.fulfill({json:data});
      }
      if(["/youtube106.css","/sprint124.css","/youtube106.js","/sprint124.js","/assets/chess.mjs"].includes(file))return route.continue();
      return route.abort();
    });
    await p.goto(origin+"/");
    const find=s=>p.locator(s);
    const click=name=>p.getByRole("button",{name,exact:true}).click();
    const move=async(from,to)=>{for(const sq of [from,to])await find('[data-square="'+sq+'"]').click();};
    await find("#youtubeHome108 .sprintBest124").waitFor();
    assert.match(await find(".sprintClock124").innerText(),/Resets in 1h/);
    assert.equal(await find(".sprintRank124").count(),0);
    await find(".ytFeed108 button").first().click();
    const ring=find("#yt106 svg circle:last-child");
    await ring.waitFor();
    const offset=await ring.evaluate(el=>parseFloat(el.style.strokeDashoffset));
    assert.ok(offset>60&&offset<106);
    await p.waitForFunction(x=>parseFloat(document.querySelector("#yt106 svg circle:last-child").style.strokeDashoffset)>x,offset);
    await move("d2","d4");
    await click("Practice again");
    const before=calls.slice();
    await move("d2","d4");
    await p.getByText(/Try another move/).waitFor();
    await move("e2","e4");
    await move("g1","f3");
    await p.getByText(/Practice complete/).waitFor();
    await click("Practice puzzle 2");
    await click("Standings");
    assert.equal(await find("#yt106 [data-state=missed]").count(),1);
    assert.equal(await find("#yt106 [data-state=expired]").count(),1);
    assert.deepEqual(await p.evaluate(()=>window.records),[]);
    assert.deepEqual(calls,before,"Practice cannot change the score");
    await click("Start · 30s");
    await find("#yt106 .yt-time").waitFor();
    await move("e2","e4");
    await p.getByText(/New personal best/).waitFor();
    await click("Standings");
    assert.equal(await find("#yt106 .sprintRank124").innerText(),"90th global percentile");
    assert.deepEqual(await p.evaluate(()=>window.sprint124Summary),{day:data.day,missed:2,solved:1});
    assert.deepEqual(await p.evaluate(()=>window.records),[5000]);
    assert.equal(await find("#yt106").evaluate(n=>n.scrollWidth<=n.clientWidth+1),true);
    await click("Share score");
    await p.waitForFunction(()=>window.card);
    const result=await p.evaluate(()=>window.card);
    assert.equal(result.title,"1 of 3 solved");
    assert.match(result.detail,/Daily Sprint · 5.000s/);
    assert.equal(result.link,origin+"/?go=sprint");
    data.ranked=9;
    await click("Refresh");
    await find("#yt106 .sprintRank124").waitFor({state:"detached"});
    assert.deepEqual(errors,[]);
    console.log("Daily Sprint timer, practice isolation, records, percentile and share passed",width);
  }finally{await ctx.close();}
};
