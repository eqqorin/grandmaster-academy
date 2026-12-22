// Run with Node 22+ and playwright-core on NODE_PATH. The server is local to CI.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const {chromium,webkit}=require("playwright-core");
const base=path.resolve(__dirname,"..");
const coordinates=require("./coordinates121.cjs");
const problems=require("../assets/problems.json");
const types={html:"text/html",js:"text/javascript",mjs:"text/javascript",css:"text/css",svg:"image/svg+xml",woff2:"font/woff2",json:"application/json",webmanifest:"application/manifest+json",png:"image/png",webp:"image/webp",tsv:"text/tab-separated-values"};
const locked=require("./locked129.cjs");
const serverFor=(fixture)=>http.createServer((req,res)=>{
  let file=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  if(file.endsWith("/"))file+="index.html";
  const full=path.resolve(base,"."+file);
  if(!full.startsWith(base+path.sep)||!["GET","HEAD"].includes(req.method))return res.writeHead(403).end();
  fs.readFile(full,(err,body)=>{
    if(err)return res.writeHead(404).end();
    res.writeHead(200,{"Content-Type":types[full.split(".").pop()]||"application/octet-stream","Cache-Control":"no-store"});
    res.end(fixture?fixture(file,body):body);
  });
});
// Separate origins keep storage, caches and workers isolated. Only the
// component server substitutes the local-only practice bootstrap.
const server=serverFor(), components=serverFor(require("./components129.cjs"));
const isolated=new Set(["core","play","navigation","race","ghost","survival","spectate","offline"]);
async function check(browser,baseURL,width) {
  const ctx=await browser.newContext({viewport:{width,height:width<600?844:900},reducedMotion:"reduce",locale:"en-US"});
  const page=await ctx.newPage();
  page.setDefaultTimeout(8500);
  const errors=[];
  page.on("pageerror",err=>{errors.push(err.message);console.log("Unhandled",err.stack)});
  // This component fixture never sends records to the live backend.
  await ctx.route("https://**/*",route=>route.abort());
  const go=async to=>page.goto(baseURL+to,{waitUntil:"domcontentloaded"});
  const find=s=>page.locator(s);
  const expect=async s=>find(s).first().waitFor({state:"visible"});
  const playLine=async (board,moves,promotion)=>{
    for(let i=0;i<moves.length;i+=2){
      const move=moves[i];
      for(const s of [move.slice(0,2),move.slice(2,4)])await find(board+' [data-square="'+s+'"]').click();
      if(move.length===5){
        const choice=move[4];
        if(promotion==="#promote")await find("#promote button").filter({hasText:"="+choice.toUpperCase()}).click();
        else await find(promotion+' [aria-label="'+({q:"queen",b:"bishop",n:"knight",r:"rook"})[choice]+'"]').click();
      }
    }
  };
  const fits=async id=>{
    const size=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
    console.log(id,width, size);
    assert.ok(size[0]<=size[1]+2,id+" overflows viewport");
  };
  try {
    await go("?go=home");
    await expect("#home");
    await expect("#puzzle78 [data-square]");
    await coordinates(find("#puzzle78"));
    await page.getByRole("button",{name:/Sign in to see player alerts/}).click();
    await expect("#access90[open] #passwordLogin");
    await find("#dismissAccount90").click();
    assert.equal(await find("#activityPanel").isVisible(),false);
    assert.equal(await find("#royalCountStatus").isVisible(),false);
    await find(width<721?".royal-bottom [data-destination=lab]":".rail77 [data-route=lab]").click();
    await expect("#lab #studyBoard button");
    await page.waitForFunction(()=>document.querySelector("#mastery97").textContent.replace(/\D/g,"").endsWith("104213"));
    await fits("Adaptive puzzles");
    const corner=await coordinates(find("#studyBoard"));
    await find("#rotate").click();
    await coordinates(find("#studyBoard"),corner==="a8"?"h1":"a8");
    await find("#rotate").click();
    const setCoords=value=>find("#coordChoice").evaluate((select,v)=>{
      select.value=v;
      select.dispatchEvent(new Event("change",{bubbles:true}));
    },value);
    await setCoords("off");
    assert.equal(await find("#studyBoard .coord").first().isVisible(),false);
    await setCoords("on");
    await coordinates(find("#studyBoard"),corner);
    const ids=new Set();
    for(let n=0;n<8;n++){
      const title=await find("#level").innerText();
      assert.ok(!ids.has(title),title);
      ids.add(title);
      await find("#another").click();
    }
    await find("#puzzleModes97 [data-go=tactics]").click();
    const line=["e1e8","g5g7","d5f6","e4d5","e8e1","a1e1"];
    for(const [i,move] of line.entries()){
      if(i===0||i===4)await coordinates(find("#tboard"),i===0?"a8":"h1");
      await playLine("#tboard",[move]);
      if(i<5)await page.waitForFunction(n=>document.querySelector("#ttitle").textContent==="Puzzle "+n,i+2);
      if(i===4){
        await find("#tactics [data-previous97] button").click();
        assert.equal(await find("#pa97title").innerText(),"Black back rank");
        await find("#pa97engine").click();
        await find("#pa97status strong").waitFor({state:"visible",timeout:22000});
        assert.match(await find("#pa97status").innerText(),/Re1#/);
        await find("#pa97next").click();
        assert.match(await find("#pa97note").innerText(),/Checkmate/);
        await fits("Previous puzzle analysis");
        await find("#pa97close").click();
        assert.equal(await find("#ttitle").innerText(),"Puzzle 6");
      }
    }
    await expect("#lab #puzzleModes97");
    const analyze=find("#lab [data-previous97] button");
    assert.equal(await analyze.innerText(),"Analyze");
    const before=await find("#level").innerText();
    await analyze.click();
    assert.equal(await find("#pa97title").innerText(),"Rook skewer");
    await find("#pa97close").click();
    assert.equal(await find("#level").innerText(),before);
    const current=problems.find(row=>row[0]===before.split(" ")[1]);
    assert.ok(current,before);
    await playLine("#studyBoard",current[2],"#promote");
    await page.waitForFunction(id=>document.querySelector("#level").innerText!==id,before);
    const after=await find("#level").innerText();
    await analyze.click();
    assert.equal(await find("#pa97step").innerText(),"0 / "+current[2].length);
    await find("#pa97close").click();
    assert.equal(await find("#level").innerText(),after);
    await fits("Immediate lab progression");
    await find("#puzzleModes97 [data-go=double97]").click();
    await expect("#double97 .dtOptions button");
    await fits("Double Take");
    await find("#double97 .dtOptions button").nth(1).click();
    await expect("#double97 [data-solved=true]");
    await go("?go=double97&pair=2");
    await expect("#double97 .dtOptions button");
    assert.match(await find("#double97").innerText(),/Qxf7/);
    await go("?go=journal84");
    await expect("#mode84");
    assert.deepEqual(await find("#mode84 option").allTextContents(),["All matches","Rated","Casual"]);
    await find("#practice97 summary").first().click();
    await expect("#practice97 [data-go=importGame]");
    await fits("Match history");
    await go("?go=coach");
    await expect("#dna97");
    await fits("Coach");
    await go("?go=progress");
    await expect("#path97");
    await fits("Progress");
    const invite=["invite","aaaaaaaaaaaaaaaaaaaaaaaa","r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4","w","h5f7"];
    await go("?go=second97#sc97="+Buffer.from(JSON.stringify(invite)).toString("base64url"));
    await expect("#second97 button");
    await page.getByRole("button",{name:"Lock in my reply"}).waitFor({state:"visible"});
    await fits("Second Chance");
    await go("?go=gameReview");
    await expect("#reviewPGN");
    const pgn='[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0';
    await find("#reviewPGN").fill(pgn);
    await find("#trainingSide").selectOption("b");
    await find("#depth").selectOption("8");
    await find("#reviewStart").click();
    await page.waitForFunction(()=>document.querySelector("#reviewStatus").textContent.includes("Review complete"),null,{timeout:35000});
    await find("#turn85 [data-second97]").click();
    await expect("#second97 .sc-panel select");
    for (const select of await find("#second97 .sc-panel select").all()) await select.selectOption({index:1});
    await page.getByRole("button",{name:"Compare solo",exact:true}).click();
    await page.waitForFunction(()=>document.querySelector("#second97").textContent.includes("Depth 12"),null,{timeout:22000});
    await fits("Free Stockfish review and replay");
    await page.getByRole("button",{name:"Play as Black",exact:true}).click();
    await expect("#arena #returnSecond97");
    await find("#returnSecond97").click();
    await expect("#second97 .sc-panel");
    await go("?go=lab");
    await expect("#lab #studyBoard button");
    await find("#lab .fold78 summary").click();
    await find("#motif option[value=quietMove]").waitFor({state:"attached"});
    await find("#motif").selectOption("quietMove");
    await page.waitForFunction(()=>document.querySelector("#mastery97").textContent.toLowerCase().includes("quiet"));
    await expect("#lab #studyBoard button");
    console.log("On-demand puzzle:",await find("#level").innerText());
    await go("puzzle/");
    await expect("#board button");
    await coordinates(find("#board"));
    const {bank}=await import("../puzzle/bank.js");
    const day=await page.evaluate(()=>Math.floor(Date.now()/86400000));
    const daily=problems.find(row=>row[0]===bank[day%bank.length][0]);
    await playLine("#board",daily[2],"#promotion");
    await find('[data-previous97="daily"] button').click();
    await expect("#pa97board");
    assert.equal(await find("#pa97step").innerText(),"0 / "+daily[2].length);
    await find("#pa97close").click();
    assert.equal(await find("h1").innerText(),"Practice");
    await fits("Daily puzzle progression");
    assert.deepEqual(errors,[]);
    console.log("OK",width);
  } catch(err) {
    console.log("Failure",width,page.url().split("#")[0],(await find("body").innerText()).slice(0,750));
    throw err;
  } finally { await ctx.close(); }
}
async function main(){
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  await new Promise(resolve=>components.listen(0,"127.0.0.1",resolve));
  const mobileWebKit=process.env.ACADEMY_BROWSER==="webkit";
  const browser=mobileWebKit?await webkit.launch({headless:true}):await chromium.launch({channel:"chrome",headless:true});
  try{
    const baseURL="http://127.0.0.1:"+server.address().port+"/";
    const componentURL="http://127.0.0.1:"+components.address().port+"/";
    const suites={core:check,beta:require("./beta100.cjs"),play:require("./play98.cjs"),member:require("./member98.cjs"),
      navigation:require("./navigation98.cjs"),match:require("./match98.cjs"),
      race:require("./race99.cjs"),ghost:require("./ghost99.cjs"),survival:require("./survival99.cjs"),
      spectate:require("./spectate98.cjs"),offline:require("./offline98.cjs")};
    if(process.argv[2] && !Object.hasOwn(suites,process.argv[2]))throw Error("Unknown browser test suite");
    const failures=[];
    for(const [name,run] of Object.entries(suites)){
      if(process.argv[2] && !process.argv.slice(2).includes(name))continue;
      for(const width of mobileWebKit?[390]:[1280,390]){
        try{
          if(name==="core"||name==="offline")await locked(browser,baseURL,width,name==="offline");
          await run(browser,isolated.has(name)?componentURL:baseURL,width);
          if(name==="match")await require("./dm-speed123.cjs")(browser,baseURL,width);
          if(name==="beta")await require("./push118.cjs")(browser,baseURL,width);
          if(name==="race")await require("./sprint124.cjs")(browser,baseURL,width);
          if(name==="ghost")await require("./profiles124.cjs")(browser,baseURL,width);
          if(name==="play")await require("./competition123.cjs")(browser,baseURL,width);
          if(name==="navigation")await require("./lines123.cjs")(browser,componentURL,width);
          if(name==="offline")await require("./resize123.cjs")(browser,componentURL,width);
          if(name==="match")await require("./custom119.cjs")(browser,baseURL,width);
        }
        catch(e){console.error("Failed suite",name,width,e);failures.push(name+" at "+width)}
      }
    }
    if(failures.length)throw Error("Failed tests in "+failures.join(", "));
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{server.close();components.close();});
