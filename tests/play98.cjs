// Guest paths only. The caller supplies a local static server and browser.
const assert = require("node:assert/strict");
const problems = require("../assets/problems.json");
const files = "abcdefgh";
const boardKey = (side, pieces) => side + ":" + pieces.sort().join(",");
const positions = new Map(problems.map(row => {
  const [fen,side] = row[1].split(" ");
  const pieces = [];
  const layout = fen.replaceAll("/","").replace(/[1-8]/g,n=>".".repeat(+n));
  for(let i=0;i<64;i++) if(layout[i] !== ".")
    pieces.push(files[i%8]+(8-(i>>3))+layout[i]);
  return [boardKey(side,pieces),row];
}));

module.exports = async function(browser,baseURL,width) {
  const server = new URL(baseURL);
  assert.ok(server.protocol==="http:" && ["127.0.0.1","localhost","[::1]"].includes(server.hostname));
  const mobile = width < 600;
  const ctx = await browser.newContext({
    viewport:{width,height:mobile?844:900},hasTouch:mobile,isMobile:mobile,
    reducedMotion:"reduce",locale:"en-US",serviceWorkers:"block"
  });
  const errors = [];
  let stage = "initialization";
  const page = await ctx.newPage();
  page.setDefaultTimeout(8500);
  page.on("pageerror",e=>errors.push(e.stack || e.message));
  const find = selector=>page.locator(selector);
  const square = (board,sq)=>find(board+' [data-square="'+sq+'"]');
  const touch = el=>mobile ? el.tap() : el.click();
  // A selection must keep the board and themed art mounted. This catches a
  // full repaint without requiring a device-dependent timing threshold.
  const selectPiece = async (board,uci)=>{
    const root=find(board),from=uci.slice(0,2),to=uci.slice(2,4);
    await square(board,from).waitFor();
    const nodes=await root.evaluateHandle(b=>[...b.querySelectorAll("[data-square],svg")]);
    try{
      await touch(square(board,from));
      assert.ok(await root.evaluate((b,old)=>old.length>=64 && old.every(n=>b.contains(n)),nodes),
        board+" selection replaced squares or artwork");
      assert.equal(await root.locator(".selected,.chosen").getAttribute("data-square"),from);
      assert.ok(await square(board,to).evaluate(tile=>tile.matches(".legal,.target") || !!tile.style.boxShadow),
        board+" missing legal destination "+to);
    }finally{await nodes.dispose();}
  };
  const move = async (board,uci)=>{
    await touch(square(board,uci.slice(0,2)));
    await touch(square(board,uci.slice(2,4)));
    if(uci.length===5){
      const name = {q:"Queen",r:"Rook",b:"Bishop",n:"Knight"}[uci[4]];
      const scope = board==="#rushBoard" ? '#rush [aria-label="Choose promotion piece"]' : "#apromo";
      await find(scope).getByRole("button",{name,exact:true}).click();
    }
  };
  const go = async (route,selector)=>{
    stage = route;
    const response = await page.goto(new URL("?go="+route,server).href,{waitUntil:"domcontentloaded"});
    assert.equal(response.status(),200);
    await find(selector).first().waitFor({state:"visible"});
  };
  const text = selector=>find(selector).innerText();
  const boardFits = async selector=>{
    const info=await find(selector).evaluate(el=>{
      const box=el.getBoundingClientRect();
      return {left:box.left,right:box.right,width:box.width,height:box.height,
        viewport:innerWidth,scroll:document.documentElement.scrollWidth};
    });
    assert.equal(await find(selector+" [data-square]").count(),64,selector+" square count");
    assert.ok(info.left>=-2 && info.right<=info.viewport+2 && info.scroll<=info.viewport+2 &&
      info.width>200 && Math.abs(info.width-info.height)<4,selector+" fit "+JSON.stringify(info));
  };
  const piece = async (board,sq,name)=>assert.equal(
    (await square(board,sq).getAttribute("aria-label")).toLowerCase(),sq+" "+name,board+" "+sq);
  const rushPuzzle = async ()=>{
    const labels=await find("#rushBoard [data-square]").evaluateAll(nodes=>nodes.map(n=>n.getAttribute("aria-label")));
    assert.equal(labels.length,64);
    const pieces=[];
    for(const label of labels){
      const [sq,side,piece]=label.split(" ");
      if(piece) pieces.push(sq+(side==="w"?piece.toUpperCase():piece));
    }
    const status=await text("#rushStatus");
    assert.match(status,/(White|Black) to move/);
    const key=boardKey(status.includes("White")?"w":"b",pieces);
    const row=positions.get(key);
    assert.ok(row,"Rush puzzle must match a visible position from the local pack: "+key);
    return row;
  };
  try {
    await ctx.route("**/*",r=>new URL(r.request().url()).origin===server.origin?r.continue():r.abort());
    await ctx.route("https://**/*",r=>r.abort());
    if(ctx.routeWebSocket)await ctx.routeWebSocket("**/*",socket=>socket.close());
    await go("arena","#aboard [data-square=e2]");
    assert.equal(await find("#amode").inputValue(),"free");
    await boardFits("#aboard");
    stage="touch input and game ending cues";
    await require("./play117.cjs").check(page);
    stage="practice selection, illegal move and "+(mobile?"touch":"drag");
    await touch(square("#aboard","e2"));
    assert.ok(await square("#aboard","e2").evaluate(el=>el.classList.contains("selected")));
    await touch(square("#aboard","e5"));
    await piece("#aboard","e2","white pawn");
    assert.equal(await text("#ahistory"),"");
    if(mobile) await move("#aboard","e2e4");
    else await square("#aboard","e2").dragTo(square("#aboard","e4"));
    await piece("#aboard","e4","white pawn");
    assert.match(await text("#astatus"),/Black to move/);
    await find("#aflip").click();
    assert.equal(await find("#aboard [data-square]").first().getAttribute("data-square"),"h1");
    await move("#aboard","d7d5");
    await move("#aboard","e4d5");
    await piece("#aboard","d5","white pawn");
    assert.match(await text("#ahistory"),/exd5/);
    await find("#aundo").click();
    await piece("#aboard","d5","black pawn");
    await piece("#aboard","e4","white pawn");
    stage="practice underpromotion and PGN export";
    await find("#arenaImport summary").click();
    const fen="7k/P7/1K6/8/8/8/7p/8 w - - 0 1";
    await find("#pgnbox").fill('[SetUp "1"]\n[FEN "'+fen+'"]\n[Result "*"]\n\n*');
    await find("#pgnin").click();
    await piece("#aboard","a7","white pawn");
    await move("#aboard","a7a8r");
    await piece("#aboard","a8","white rook");
    await find("#pgnout").click();
    assert.match(await find("#pgnbox").inputValue(),/a8=R\+/);
    stage="practice checkmate, result and replay";
    await find("#areset").click();
    await require("./play117.cjs").watchMate(page);
    for(const uci of ["f2f3","e7e5","g2g4","d8h4"])await move("#aboard",uci);
    await find("#mateResult").waitFor({state:"visible"});
    assert.match(await text("#mateReason"),/Checkmate/);
    await require("./play117.cjs").verifyMate(page);
    assert.match(await text("#mateHeading"),/Black wins/);
    assert.equal(await square("#aboard","e8").locator(".mateCrown").count(),1);
    await find("#mateResult").getByRole("button",{name:"Play again",exact:true}).click();
    await piece("#aboard","d8","black queen");
    assert.match(await text("#astatus"),/White to move/);
    stage="bot automatic reply";
    await find("#amode").selectOption("random");
    await move("#aboard","e2e4");
    await page.waitForFunction(()=>document.querySelector("#astatus").textContent.includes("White to move"));
    assert.match(await text("#ahistory"),/1\. e4\s+\S+/);

    await go("rush","#rushStart");
    await find("#rushStart").click();
    await find("#rushBoard [data-square]").first().waitFor();
    await boardFits("#rushBoard");
    await require("./coordinates121.cjs")(find("#rushBoard"));
    stage="Rush survival solve and next board";
    const {Chess}=await import("../assets/chess.mjs");
    const first=await rushPuzzle();
    await selectPiece("#rushBoard",first[2][0]);
    for(let ply=0;ply<first[2].length;ply+=2)await move("#rushBoard",first[2][ply]);
    assert.match(await text("#rushStats"),/1 solved.*0\/3 mistakes/);
    const used=new Set([first[0]]);
    stage="Rush three strikes and restart";
    for(let miss=1;miss<=3;miss++){
      const problem=await rushPuzzle();
      assert.ok(!used.has(problem[0]),"Unexpected repeated Rush position "+problem[0]);
      used.add(problem[0]);
      const wrong=new Chess(problem[1]).moves({verbose:true}).find(m=>m.lan!==problem[2][0]&&!m.san.endsWith("#"));
      assert.ok(wrong,"No legal alternative on "+problem[0]);
      await move("#rushBoard",wrong.lan);
      assert.ok((await text("#rushStats")).includes(miss+"/3 mistakes"));
    }
    assert.match(await text("#rushStatus"),/Three mistakes.*1 solved/);
    assert.equal(await find("#rushBoard [data-square]").count(),0);
    await find('#rushMode input[value="3"] + span').click();
    await find("#rushStart").click();
    await find("#rushBoard [data-square]").first().waitFor();
    assert.match(await text("#rushStats"),/0 solved.*0\/3 mistakes.*(3:00|2:\d\d)/);
    await find("#rushStart").click();
    assert.match(await text("#rushStatus"),/Run ended/);

    await go("lab","#puzzleModes97 [data-go=tactics]");
    await find("#puzzleModes97 [data-go=tactics]").click();
    stage="Starter selection and changing pieces";
    await selectPiece("#tboard","f2f3");
    await selectPiece("#tboard","e1e8");
    assert.equal(await square("#tboard","f3").evaluate(tile=>tile.style.boxShadow),"");
    await touch(square("#tboard","e8"));
    await page.waitForFunction(()=>document.querySelector("#ttitle").textContent==="Puzzle 2");

    await go("library","#search");
    stage="opening search and Italian Game recall";
    await find("#search").fill("Italian Game");
    await find('#cards [data-lesson="0"]').click();
    assert.equal(await text("#name"),"Italian Game");
    await boardFits("#board");
    await find("#drill").click();
    await move("#board","d2d4");
    assert.match(await text("#feedback"),/outside the training line/);
    await find("#restart").click();
    for(const [i,uci] of ["e2e4","g1f3","f1c4"].entries()){
      await move("#board",uci);
      if(i<2)await page.waitForFunction(()=>document.querySelector("#turn").textContent==="White to move");
    }
    assert.match(await text("#feedback"),/Perfect recall/);
    await go("opening-0-b","#train #board [data-square]");
    await page.waitForFunction(()=>document.querySelector("#turn").textContent==="Black to move");
    await move("#board","e7e5");
    await page.waitForFunction(()=>document.querySelector("#turn").textContent==="Black to move");
    await move("#board","b8c6");
    await page.waitForFunction(()=>document.querySelector("#turn").textContent==="Line complete");
    assert.match(await text("#feedback"),/Perfect recall/);

    await go("paths","#syllabus article button");
    stage="guided lesson and saved continuation";
    const resume=find("#syllabus article button").first();
    // The catalog may finish loading and replace the lesson button during navigation.
    await resume.filter({hasText:"First steps"}).waitFor();
    await resume.click();
    await boardFits("#studyBoard");
    await selectPiece("#studyBoard","e2e4");
    await find("#rotate").click();
    assert.equal(await find("#studyBoard .selected").getAttribute("data-square"),"e2");
    assert.ok(await square("#studyBoard","e4").evaluate(tile=>tile.classList.contains("legal")));
    await find("#rotate").click();
    await move("#studyBoard","e2e4");
    await piece("#studyBoard","d5","black pawn");
    await move("#studyBoard","e4d5");
    assert.match(await text("#outcome"),/Clean solve/);
    await find("#lessonIndex83").click();
    await resume.filter({hasText:/Continue learning.*Develop with purpose/is}).waitFor();
    await go("paths","#syllabus article button");
    await resume.filter({hasText:"Develop with purpose"}).waitFor();
    await resume.click();
    assert.equal(await text("#topic"),"Develop with purpose");
    for(const uci of ["e2e4","g1f3","f1c4","e1g1"])await move("#studyBoard",uci);
    await piece("#studyBoard","g1","white king");
    await piece("#studyBoard","f1","white rook");
    assert.match(await text("#outcome"),/Clean solve/);
    await find("#continue").click();
    assert.equal(await text("#topic"),"Meet a mating threat");

    // Use an isolated two-row pack for a deterministic regression: the real
    // position has two legal mates and the second ID changes only move counters.
    const mate = problems.find(r=>r[0]==="001KR");
    const duplicate = [...mate];
    duplicate[0]="dupe1";
    duplicate[1]=mate[1].split(" ").slice(0,4).join(" ")+" 5 32";
    assert.equal(mate[2][0],"f1f8");
    assert.equal(new Chess(mate[1]).move("d1d8").san,"Rd8#");
    await page.route(new URL("assets/problems.json",server).href,r=>r.fulfill({json:[mate,duplicate]}));
    await go("rush","#rushStart");
    stage="Rush alternate mate and position deduplication";
    await find("#rushStart").click();
    await find("#rushBoard [data-square]").first().waitFor();
    await move("#rushBoard","d1d8");
    assert.match(await text("#rushStats"),/1 solved.*0\/3 mistakes/);
    assert.match(await text("#rushStatus"),/All puzzles completed/);
    stage="Daily puzzle selection and deselection";
    await page.goto(new URL("puzzle/?id=001KR",server).href,{waitUntil:"domcontentloaded"});
    await selectPiece("#board","f1f8");
    await touch(square("#board","f1"));
    assert.equal(await find("#board .chosen,#board .target").count(),0);
    await move("#board","f1f8");
    assert.match(await text("#feedback"),/Checkmate/);
    assert.deepEqual(errors,[]);
    console.log("Guest play, Rush, openings and lessons passed",width);
  } catch(error) {
    const state=await find("body").innerText({timeout:1000}).catch(()=>"Page unavailable");
    throw new Error("Guest play "+width+"px, "+stage+" at "+page.url()+"\n"+error.message+
      "\nVisible page: "+state.slice(0,1350)+"\nPage errors: "+errors.join("\n"),{cause:error});
  } finally { await ctx.close(); }
};
