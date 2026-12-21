// Run with Node 22+ and playwright-core on NODE_PATH. The server is local to CI.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const http=require("node:http");
const {chromium}=require("playwright-core");
const base=path.resolve(__dirname,"..");
const types={html:"text/html",js:"text/javascript",mjs:"text/javascript",css:"text/css",svg:"image/svg+xml",woff2:"font/woff2",json:"application/json",webmanifest:"application/manifest+json",png:"image/png",webp:"image/webp",tsv:"text/tab-separated-values"};
const server=http.createServer((req,res)=>{
  let file=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  if(file.endsWith("/"))file+="index.html";
  const full=path.resolve(base,"."+file);
  if(!full.startsWith(base+path.sep)||!["GET","HEAD"].includes(req.method))return res.writeHead(403).end();
  fs.readFile(full,(err,body)=>{
    if(err)return res.writeHead(404).end();
    res.writeHead(200,{"Content-Type":types[full.split(".").pop()]||"application/octet-stream","Cache-Control":"no-store"});
    res.end(body);
  });
});
async function check(browser,width,baseURL) {
  const ctx=await browser.newContext({viewport:{width,height:width<600?844:900},reducedMotion:"reduce",locale:"en-US"});
  const page=await ctx.newPage();
  page.setDefaultTimeout(8500);
  const errors=[];
  page.on("pageerror",err=>{errors.push(err.message);console.log("Unhandled",err.stack)});
  // Browser exercises are guest-only. Never send records to the live backend.
  await ctx.route("https://**/*",route=>route.abort());
  const go=async to=>page.goto(baseURL+to,{waitUntil:"domcontentloaded"});
  const find=s=>page.locator(s);
  const expect=async s=>find(s).first().waitFor({state:"visible"});
  const fits=async id=>{
    const size=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
    console.log(id,width, size);
    assert.ok(size[0]<=size[1]+2,id+" overflows viewport");
  };
  try {
    await go("?go=home");
    await expect("#home");
    await find(width<721?".royal-bottom [data-destination=lab]":".rail77 [data-route=lab]").click();
    await expect("#lab #studyBoard button");
    await page.waitForFunction(()=>document.querySelector("#mastery97").textContent.replace(/\D/g,"").endsWith("104213"));
    await fits("Adaptive puzzles");
    const ids=new Set();
    for(let n=0;n<8;n++){
      const title=await find("#level").innerText();
      assert.ok(!ids.has(title),title);
      ids.add(title);
      await find("#another").click();
    }
    await find("#puzzleModes97 [data-go=tactics]").click();
    const line=["e1e8","g5g7","d5f6","e4d5","e8e1","a1e1"];
    for(const move of line){
      for(const s of [move.slice(0,2),move.slice(2)])await find('#tboard [data-square="'+s+'"]').click();
      assert.equal(await find("#tturn").innerText(),"Solved");
      await find("#tnext").click();
    }
    await expect("#lab #puzzleModes97");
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
    assert.deepEqual(errors,[]);
    console.log("OK",width);
  } catch(err) {
    console.log("Failure",width,page.url().split("#")[0],(await find("body").innerText()).slice(0,750));
    throw err;
  } finally { await ctx.close(); }
}
async function main(){
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try{
    for(const width of [1280,390])await check(browser,width,"http://127.0.0.1:"+server.address().port+"/");
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
