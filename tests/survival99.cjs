// Browser and loopback static server supplied by the main integration suite.
const assert = require("node:assert/strict");
const rows = require("../assets/problems.json");

module.exports = async function(browser,baseURL,width) {
  const server = new URL(baseURL), mobile = width < 600;
  assert.ok(server.protocol === "http:" && ["127.0.0.1","localhost","[::1]"].includes(server.hostname));
  const { Chess } = await import("../assets/chess.mjs");
  const context = await browser.newContext({
    viewport:{width,height:mobile?844:900},hasTouch:mobile,isMobile:mobile,
    locale:"en-US",reducedMotion:"reduce",serviceWorkers:"block"
  });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8500);
  page.on("pageerror",e=>errors.push(e.stack || e.message));
  const find = selector => page.locator(selector);
  const click = selector => mobile ? find(selector).tap() : find(selector).click();
  const text = selector => find(selector).innerText();
  const lab = async () => {
    const level = await text("#level");
    const row = rows.find(r=>r[0]===level.split(" ")[1]);
    assert.ok(row,level);
    return row;
  };
  const labState = () => page.evaluate(() => ({
    xp:window.academyScore().xp,
    rating:document.getElementById("rating97").textContent,
    level:document.getElementById("level").textContent,
    board:document.getElementById("studyBoard").innerHTML
  }));
  const move = async (board,lan) => {
    for (const sq of [lan.slice(0,2),lan.slice(2,4)]) await click(board+' [data-square="'+sq+'"]');
    if (lan.length === 5) {
      if (board === "#studyBoard") await find("#promote button").filter({hasText:"="+lan[4].toUpperCase()}).click();
      else await find("#phActions99 button").filter({hasText:({q:"queen",n:"knight",r:"rook",b:"bishop"})[lan[4]]}).click();
    }
  };
  const wrong = row => new Chess(row[1]).moves({verbose:true}).find(m=>m.lan!==row[2][0] && !m.san.endsWith("#")).lan;
  const solve = async row => {
    for (let i=0;i<row[2].length;i+=2) await move("#phBoard99",row[2][i]);
  };
  const currentRun = async () => {
    const labels = await find("#phBoard99 [data-square]").evaluateAll(nodes=>nodes.map(n=>n.getAttribute("aria-label")));
    assert.equal(labels.length,64);
    const side = labels[0].startsWith("a8") ? "w" : "b";
    const layout = labels.map(label=>{
      const [,color,name] = label.split(" ");
      const code = name==="knight" ? "n" : name?.[0];
      return !code ? "." : color==="White" ? code.toUpperCase() : code;
    });
    if(side==="b") layout.reverse();
    const row = rows.find(r=>r[1].split(" ")[1]===side &&
      r[1].split(" ")[0].replaceAll("/","").replace(/[1-8]/g,n=>".".repeat(+n))===layout.join(""));
    assert.ok(row,"Visible survival position must match the local bank");
    return row;
  };
  let stage = "load Puzzle Lab";
  try {
    await context.route("**/*",r=>new URL(r.request().url()).origin===server.origin ? r.continue() : r.abort());
    if (context.routeWebSocket) await context.routeWebSocket("**/*",s=>s.close());
    await page.goto(new URL("?go=lab",server).href,{waitUntil:"domcontentloaded"});
    await find("#lab #studyBoard button").first().waitFor();
    stage = "skip, miss and resume without revealing the current position";
    const skipped = await lab();
    await click("#another");
    const missed = await lab();
    assert.notEqual(missed[1],skipped[1]);
    await move("#studyBoard",wrong(missed));
    await click("#puzzleLog99");
    assert.match(await text("#phBody99 article:first-of-type"),/Current puzzle/);
    assert.equal(await find("#phBody99 .phAnalyze99").count(),0);
    await click("#phBody99 article:first-of-type button");
    assert.equal((await lab())[1],missed[1]);
    await click("#another");
    const baseline = await labState();
    stage = "retry history, solve and analyze without lab credit";
    await click("#puzzleLog99");
    assert.match(await text("#phBody99 article:last-of-type"),/Skipped/);
    assert.match(await text("#phBody99 article:first-of-type"),/Missed/);
    await click("#phBody99 article:first-of-type .phRetry99");
    await solve(missed);
    await click("#phActions99 .phAnalyze99");
    assert.equal(await text("#pa97step"),"0 / "+missed[2].length);
    await click("#pa97close");
    await click("#phBack99");
    assert.match(await text("#phBody99 article:first-of-type"),/Solved on retry/);
    await click("#phClose99");
    assert.deepEqual(await labState(),baseline);
    stage = "Survival solves, immediate advance and first miss ends run";
    await click("#survival99");
    await find("#phBoard99 [data-square]").first().waitFor();
    const fits = await find("#phBoard99").evaluate(node=>{
      const box = node.getBoundingClientRect();
      return box.width>200 && box.left>=0 && box.right<=innerWidth && Math.abs(box.width-box.height)<3;
    });
    assert.ok(fits,"Survival board fits "+width);
    const first = await currentRun();
    assert.ok(![skipped[1],missed[1],(await lab())[1]].includes(first[1]));
    await solve(first);
    assert.match(await text("#phStats99"),/Streak 1 .*Best 1/);
    const second = await currentRun();
    assert.notEqual(second[1],first[1]);
    await move("#phBoard99",wrong(second));
    assert.match(await text("#phStatus99"),/Run over at 1/);
    await click("#phActions99 .phRetry99");
    await solve(second);
    await click("#phClose99");
    assert.deepEqual(await labState(),baseline);
    assert.deepEqual(await page.evaluate(()=>window.puzzleStats99()),{streak:0,best:1,total:1});
    stage = "local history and best survive reload";
    await page.reload({waitUntil:"domcontentloaded"});
    await click("#puzzleLog99");
    assert.match(await text("#phBody99 article:first-of-type"),/Solved on retry .*Survival/);
    assert.deepEqual(await page.evaluate(()=>window.puzzleStats99()),{streak:0,best:1,total:1});
    assert.deepEqual(errors,[]);
    console.log("Puzzle history, retry and Survival passed",width);
  } catch (error) {
    const state = await find("#puzzleHistory99").innerText({timeout:600}).catch(()=>text("#level"));
    throw new Error("Puzzle history "+width+"px, "+stage+" at "+page.url()+"\n"+error.message+
      "\nState: "+state.slice(0,1200)+"\nPage errors: "+errors.join("\n"),{cause:error});
  } finally { await context.close(); }
};
