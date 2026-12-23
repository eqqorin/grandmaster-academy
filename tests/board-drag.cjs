// Run from the repository root with Node and Playwright. No external requests.
const {chromium,webkit}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const read=path=>fs.readFileSync(path,"utf8");
const fen="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const mocks={
  "library-data.js":"export const openings=[];",
  "training.js":"export const nextDrills=()=>[],record=()=>{},complete=()=>{},initTraining=()=>{};",
  "pgn123.js":"export const installPgn123=()=>{};",
  "match-history97.js":"export const saveImport=()=>{};",
  "online.js":"export const request=async()=>({});",
  "previous97.js":"",
  "puzzle-analysis97.js":"export const analyzePuzzle97=()=>{};",
  "puzzle/guest90.js":"export const guestDaily=()=>{},loadPractice=()=>{},savePractice=()=>{};",
  "config.js":"export const project='',publishable='';",
  "signals125.js":"export const usage125=()=>()=>{};"
};
(async()=>{
 const engine=process.env.BROWSER==="webkit"?webkit:chromium;
 const browser=await engine.launch({executablePath:process.env.CHROME_PATH});
 try{
 for(const width of [1280,390]){
  const page=await browser.newPage({viewport:{width,height:960},hasTouch:true});
  page.setDefaultTimeout(3000);
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack)});
  await page.route("**/*",route=>{
    const path=new URL(route.request().url()).pathname.slice(1);
    if(!path||path==="puzzle/"){
      const html=read(path+"index.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>|<link\b[^>]*>|<meta[^>]*Content-Security-Policy[^>]*>/gi,"");
      return route.fulfill({body:html,contentType:"text/html"});
    }
    if(path==="assets/problems.json")return route.fulfill({json:[["example",fen,["e2e4"],800]]});
    if(path.includes("stockfish"))return route.abort();
    if(!/\.(?:m?js|css)$/.test(path))return route.fulfill({status:204});
    return route.fulfill({body:mocks[path]??read(path),contentType:path.endsWith(".css")?"text/css":"text/javascript"});
  });
  async function boot(puzzle=false){
    await page.goto("https://test.invalid/"+(puzzle?"puzzle/?id=example":""));
    for(const file of [...(puzzle?["puzzle/puzzle.css"]:["base122.css","studio140.css"]),"board-drag.css"])
      await page.addStyleTag({url:"/"+file});
    await page.addScriptTag({url:"/pieces.js"});
    await page.addScriptTag({url:"/board-drag.js"});
    await page.evaluate(()=>{
      document.body.hidden=false;
      document.body.removeAttribute("class");
      window.academyBoardTheme={read:()=>({coords:"on"})};
      window.Worker=class{postMessage(){} terminate(){}};
    });
  }
  let root;
  const cell=name=>page.locator(root+' [data-square="'+name+'"]');
  async function point(name){
    const r=await cell(name).boundingBox();
    assert.ok(r?.width&&r?.height,name+" missing on "+root);
    return [r.x+r.width/2,r.y+r.height/2];
  }
  async function pickup(from,to){
    await page.mouse.move(...await point(from));await page.mouse.down();
    const [x,y]=await point(to);
    await page.mouse.move(x,y,{steps:6});
    await page.waitForFunction(([x,y])=>{
      const r=document.querySelector(".academy-drag-piece")?.getBoundingClientRect();
      return r&&Math.abs(x-r.left-r.width/2)<2&&Math.abs(y-r.top-r.height/2)<2;
    },[x,y]);
    assert.equal(await page.locator("[data-drag-source]").count(),1);
  }
  async function drop(from,to){
    await pickup(from,to);await page.mouse.up();
    assert.equal(await page.locator(".academy-drag-piece,[data-drag-source],[data-drag-target]").count(),0);
  }
  await boot();
  await page.evaluate(async()=>{
    const {mountStudio}=await import("/studio140.js");
    document.body.innerHTML='<main></main>';
    window.start=fen=>window.studio=mountStudio(document.querySelector("main"),{chapters:[{title:"Drag",fen}]});
    window.start();
  });
  root=".st-board";
  const history=()=>page.evaluate(()=>studio.position().history);
  await page.evaluate(()=>{
    const animate=Element.prototype.animate;
    window.animations=[];
    Element.prototype.animate=function(frames,opts){
      if(this.classList.contains("piece-custom"))window.animations.push(frames);
      return animate.call(this,frames,opts);
    };
  });
  await pickup("e2","h8");
  assert.deepEqual(await history(),[]);
  await page.mouse.move(...await point("e5"));
  await page.mouse.up();
  assert.deepEqual(await history(),[]);
  await drop("e2","d2");
  await pickup("b1","c3");await page.mouse.move(1,1);await page.mouse.up();
  await pickup("g1","f3");await page.keyboard.press("Escape");await page.mouse.up();
  assert.deepEqual(await history(),[]);
  await drop("e2","e4");
  assert.deepEqual(await history(),["e4"]);
  await drop("d7","d5");await drop("e4","d5");
  assert.deepEqual(await history(),["e4","d5","exd5"]);
  assert.equal(await page.evaluate(()=>animations.length),0);
  await cell("b8").click();await cell("c6").click();
  assert.deepEqual(await history(),["e4","d5","exd5","Nc6"]);
  await page.waitForFunction(()=>animations.length===1);
  await page.emulateMedia({reducedMotion:"reduce"});
  await cell("g1").click();await cell("f3").click();
  await page.waitForTimeout(160);
  assert.equal(await page.evaluate(()=>animations.length),1);
  await page.emulateMedia({reducedMotion:"no-preference"});
  console.log(width,"tap movement and reduced motion passed");
  await page.evaluate(()=>{start("k3r3/8/8/8/8/8/4R3/4K3 w - - 0 1")});
  await drop("e2","f2");assert.deepEqual(await history(),[]);
  await page.evaluate(()=>{start("4k3/8/8/8/8/8/8/4K2R w K - 0 1")});
  await drop("e1","g1");assert.deepEqual(await history(),["O-O"]);
  await page.evaluate(()=>{start("4k3/P7/8/8/8/8/8/4K3 w - - 0 1")});
  await drop("a7","a8");assert.deepEqual(await history(),[]);
  await page.getByRole("button",{name:"Promote to knight"}).click();
  assert.deepEqual(await history(),["a8=N"]);
  if(engine===chromium){
    await page.evaluate(()=>{start()});
    const cdp=await page.context().newCDPSession(page);
    const touch=async(type,name)=>{
      const [x,y]=name?await point(name):[];
      await cdp.send("Input.dispatchTouchEvent",{type,touchPoints:name?[{x,y}]:[]});
    };
    await touch("touchStart","g1");await touch("touchMove","g4");await touch("touchEnd");
    assert.deepEqual(await history(),[]);
    await touch("touchStart","e2");await touch("touchMove","e4");await touch("touchCancel");
    assert.deepEqual(await history(),[]);
    await touch("touchStart","g1");await touch("touchMove","f3");await touch("touchEnd");
    assert.deepEqual(await history(),["Nf3"]);
    await cdp.detach();
    console.log(width,"touch passed");
  }
  console.log(width,"study, captures, cancellation, pins, castling, promotion passed");
  await boot();
  await page.evaluate(async()=>{
    const area=document.querySelector("#analysisBoard");
    document.body.prepend(area);area.classList.remove("hidden");
    await import("/boards.js");
    dispatchEvent(new CustomEvent("visit",{detail:"analysisBoard"}));
  });
  root="#board66";
  await page.locator(root).scrollIntoViewIfNeeded();
  const position=()=>page.locator("#fen66").inputValue();
  await drop("e2","e5");assert.equal(await position(),fen);
  await drop("e2","e4");assert.match(await position(),/4P3.* b /);
  await page.evaluate(()=>document.querySelector("#flip66").click());
  await drop("c7","c5");assert.match(await position(),/2p5.* w /);
  console.log(width,"analysis and flipped analysis passed");
  await boot();
  await page.evaluate(async fen=>{
    const dialog=document.createElement("dialog");
    dialog.id="dragTest";
    document.body.append(dialog);
    const {render119}=await import("/custom-board119.js");
    window.sent=[];
    const game={id:"test",fen,side:"w",opponent:"Bot",version:1,status:"active",moves:[]};
    render119(dialog,game,{act:async(op,data)=>{window.sent.push([op,data.move]);}});
    dialog.showModal();
    const board=document.querySelector("#customBoard119");
    const pawn=board.querySelector('[data-square="e2"]');
    pawn.firstChild.remove();
    const span=document.createElement("span");
    span.className="piece-custom";
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=32;
    canvas.getContext("2d").fillRect(0,0,32,32);
    span.append(canvas);pawn.append(span);
  },fen);
  await page.addStyleTag({content:"#dragTest{padding:4px;width:92vw}#customBoard119{width:min(80vw,420px);display:grid;grid-template:repeat(8,1fr)/repeat(8,1fr);aspect-ratio:1}"});
  root="#customBoard119";
  await page.locator(root).scrollIntoViewIfNeeded();
  await pickup("e2","h7");
  assert.equal(await page.evaluate(()=>document.querySelector(".academy-drag-piece canvas").getContext("2d").getImageData(1,1,1,1).data[3]),255);
  assert.deepEqual(await page.evaluate(()=>window.sent),[]);
  await page.mouse.up();
  assert.deepEqual(await page.evaluate(()=>window.sent),[]);
  await drop("e2","e4");
  assert.deepEqual(await page.evaluate(()=>window.sent),[["move","e2e4"]]);
  console.log(width,"modal game and canvas passed");
  await boot();
  await page.evaluate(()=>{
    const arena=document.querySelector("#arena");
    document.body.prepend(arena);
    arena.classList.remove("hidden");
    window.academyLocalProfile="guest";
    window.motion85=()=>{};
  });
  for(const file of ["board-colors.js","mate.js","openings.js","appearance.js"])await page.addScriptTag({url:"/"+file});
  await page.evaluate(async()=>{await import("/arena.js")});
  root="#aboard";
  await page.locator(root).scrollIntoViewIfNeeded();
  assert.equal(await cell("e2").getAttribute("data-piece-signature"),"wp");
  await drop("e2","e5");
  assert.equal(await cell("e2").getAttribute("data-piece-signature"),"wp");
  await drop("e2","e4");
  assert.equal(await cell("e4").getAttribute("data-piece-signature"),"wp");
  console.log(width,"practice arena passed");
  await page.evaluate(()=>{
    const lesson=document.querySelector("#board").closest("section");
    document.body.prepend(lesson);
    lesson.classList.remove("hidden");
  });
  root="#board";
  await page.locator(root).scrollIntoViewIfNeeded();
  await drop("e2","e5");
  await drop("e2","e4");
  assert.match(await cell("e4").getAttribute("aria-label"),/White pawn/i);
  console.log(width,"opening lesson passed");
  await boot(true);
  await page.evaluate(async()=>{await import("/puzzle/puzzle.js")});
  root="#board";
  await cell("e2").waitFor();
  await page.locator(root).scrollIntoViewIfNeeded();
  await drop("e2","e5");
  assert.equal(await cell("e2").locator("svg").count(),1);
  await drop("e2","e4");assert.equal(await cell("e4").locator("svg").count(),1);
  console.log(width,"puzzle passed");
  assert.deepEqual(errors,[]);
  await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
