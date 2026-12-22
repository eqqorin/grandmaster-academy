// Local-only match integration. Use the real board, inputs, clocks, reconnect
// and result dialog. No credentials, matchmaking or network fixtures are shared.
const assert=require("node:assert/strict");
const puzzles=require("../assets/problems.json");

module.exports=async function match98(browser,baseURL,width){
  const origin=new URL(baseURL).origin;
  assert.match(origin,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  const mobile=width<721;
  const ctx=await browser.newContext({viewport:{width,height:mobile?844:900},
    reducedMotion:"reduce",locale:"en-US",serviceWorkers:"block",hasTouch:mobile});
  const {Chess}=await import("../assets/chess.mjs");
  const board=new Chess(), line=["e2e4","e7e5","d1h5","b8c6","f1c4","g8f6","h5f7"];
  const me="TestKnight",them="RookCheck",id="00000000-0000-4000-8000-000000000098";
  const user={id:"11111111-2222-4333-8444-555555555598",email:"match@example.invalid"};
  const session={user,access_token:"fixture-only-match",refresh_token:"fixture-only-renew",
    expires_at:Math.floor(Date.now()/1000)+3600};
  const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,PUT,OPTIONS",
    "access-control-allow-headers":"authorization,apikey,content-type","content-type":"application/json",
    "cache-control":"no-store"};
  let active=false, revision=0,progress=null,phase="lobby",queued=0,reads=0,restored=false;
  let searching=false,paired=false,rejectLobby=true;
  const errors=[],sent=[],moves=[],calls=[];
  const left={w:600000,b:600000};
  let since=Date.now();
  function updateClock(){
    const now=Date.now();
    if(active)left[board.turn()]-=now-since;
    since=now;
  }
  function play(move){
    assert.equal(move,line[moves.length]);
    updateClock();
    board.move(move);
    moves.push(move);
    active=!board.isCheckmate();
  }
  function snapshot(){
    updateClock();
    if(searching)return {id,white:me,black:"",kind:"queue",side:"w",rated:mobile,seconds:600,inc:0,pool:"Rapid",
      version:0,moves:[],waiting:true,offer:null,white_ms:left.w,black_ms:left.b,result:null,reason:null,delta:0};
    return {id,white:me,black:them,kind:"queue",side:"w",rated:mobile,seconds:600,inc:0,pool:"Rapid",
      version:1+moves.length,moves:[...moves],waiting:false,offer:null,white_ms:left.w,black_ms:left.b,
      result:active?null:"1-0",reason:active?null:"Checkmate",stamp:new Date().toISOString(),delta:mobile?8:0};
  }
  // Each navigation starts with a synthetic returning member, as in member98.cjs.
  await ctx.addInitScript(({origin,session})=>{
    if(location.origin===origin)sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify(session));
  },{origin,session});
  await ctx.routeWebSocket("**/*",socket=>socket.close());
  await ctx.route("**/*",async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin===origin)return route.continue();
    if(url.protocol!=="https:"||!url.hostname.endsWith(".supabase.co"))return route.abort();
    if(request.method()==="OPTIONS")return route.fulfill({status:204,headers});
    const endpoint=url.pathname.split("/").at(-1),data=request.postDataJSON()||{};
    const send=(value,status=200)=>route.fulfill({status,headers,body:JSON.stringify(value)});
    try{
      switch(endpoint){
        case "settings":return send({external:{}});
        case "user":return send(user);
        case "academy_fair126":
          assert.ok(mobile && board.isCheckmate());
          assert.deepEqual(data,{op:"report",payload:{id}});
          return send({ok:true});
        case "academy_membership":return send({verified:true,handle:me});
        case "academy_progress":return send(progress?[progress]:[]);
        case "save_academy_v81":
          progress={revision:++revision,payload:data.snapshot,modified:new Date().toISOString()};
          return send(revision);
        case "academy_card":return send({name:me,mine:true,font:"classic",bio:"",badge:"",clean:0,revision:1});
        case "academy_flags":return send({[me]:"US",[them]:"US"});
        case "academy_region":return send({code:"US"});
        case "academy_room96":return send({items:[],slot:1});
        case "academy-kingdom":
          assert.equal(request.headers().authorization,"Bearer "+session.access_token);
          assert.equal(data.op,"kingdom");
          assert.ok(["pulse","away"].includes(data.period));
          return send({online:2,completed:0,active:active?1:0});
        case "academy-public":
          calls.push(data.op);
          assert.equal(request.headers().authorization,"Bearer "+session.access_token);
          if(data.op==="lobby"){
            if(rejectLobby){rejectLobby=false;return send({error:"Temporary lobby outage"},503)}
            if(active)restored=true;
            return send({name:me,rating:800,active:active?id:null,history:[],stats:{wins:0,draws:0,games:0},leaders:[]});
          }
          if(data.op==="queue"){
            assert.equal(++queued,1);
            assert.equal(data.seconds,600);assert.equal(data.inc,0);assert.equal(data.rated,mobile);
            searching=true;
            return send(snapshot());
          }
          if(data.op==="move"){
            assert.equal(data.id,id);assert.equal(data.version,moves.length+1);
            assert.equal(board.turn(),"w");
            sent.push(data.move);play(data.move);
            return send(snapshot());
          }
          if(data.op==="read"){
            assert.equal(data.id,id);reads++;
            if(searching&&paired){searching=false;since=Date.now();active=true}
            if(active&&board.turn()==="b")play(line[moves.length]);
            return send(snapshot());
          }
          if(data.op==="contact")return send({state:"off",items:[],messages:[]});
          if(data.op==="social")return send({me,items:[],friends:[],requests:[],alerts:[]});
          return send({items:[],queue:[],online:0,completed:0,active:0});
        default:return send({error:"No local fixture"},403);
      }
    }catch(e){
      errors.push(endpoint+" "+e.message);
      return send({error:"Match fixture rejected request"},400);
    }
  });

  const page=await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror",e=>errors.push(e.stack||e.message));
  const find=s=>page.locator(s);
  const visible=s=>find(s).first().waitFor({state:"visible"});
  const square=sq=>find('#liveBoard [data-square="'+sq+'"]');
  const press=async tile=>mobile?tile.tap():tile.click();
  const open=async()=>page.goto(baseURL+"?go=online",{waitUntil:"domcontentloaded"});
  const fits=async name=>{
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.ok(overflow<=2,name+" horizontal overflow "+overflow+"px");
  };
  try{
    await open();
    await visible("body.member94:not(.locked81) #online #lobby");
    // Returning to the foreground should retry an interrupted lobby immediately,
    // before the normal 5 second timer (which may have fired while hidden).
    await find("#netState").filter({hasText:"Temporary lobby outage"}).waitFor({state:"attached"});
    await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
    await find("#netState").filter({hasText:"Ready to play."}).waitFor({state:"attached",timeout:3000});
    assert.equal(calls.filter(op=>op==="lobby").length,2);
    await visible("#lobby #casual:enabled");
    await page.waitForFunction(()=>document.getElementById("communityCounts").textContent==="2 online");
    await fits("Lobby");
    await find(mobile?"#rated":"#casual").click();
    phase="queue practice";
    await visible("#gameActions [data-cancel99]");
    await press(find("#queueStart99"));
    await visible("#queueBoard99 [data-square]");
    const practice=find("#queueBoard99"),puzzleId=await practice.getAttribute("data-puzzle");
    const [move]=puzzles.find(row=>row[0]===puzzleId)[2];
    assert.equal(await practice.locator("[data-square]").count(),64);
    await fits("Queue practice");
    await press(practice.locator('[data-square="'+move.slice(0,2)+'"]'));
    await press(practice.locator('[data-square="'+move.slice(2)+'"]'));
    await visible("#queueAnalyze99");
    await page.waitForFunction(id=>document.querySelector("#queueBoard99")?.dataset.puzzle!==id,puzzleId);
    if(mobile){
      await press(find("#queueAnalyze99"));
      await visible("#pa97[open] #queueReview99 button");
    }else{
      const nextId=await practice.getAttribute("data-puzzle");
      const from=puzzles.find(row=>row[0]===nextId)[2][0].slice(0,2);
      await press(practice.locator('[data-square="'+from+'"]'));
      await visible('#queueBoard99 [aria-pressed="true"]');
    }
    assert.deepEqual(sent,[]);
    if(!mobile){
      phase="Keep the public search alive while training";
      await page.evaluate(()=>window.page("lab"));
      await visible("#search124");
      assert.match(await find("#search124").innerText(),/Searching/);
      await fits("Background search");
    }
    paired=true;
    phase="initial clock";
    await visible("#match #liveBoard [data-square=e2]");
    assert.equal(await find("#queue99, #pa97").count(),0);
    assert.equal(await find("#search124").isVisible(),false);
    await visible("#paired124");
    assert.match(await find("#paired124").innerText(),/Match found/);
    assert.deepEqual(sent,[]);
    assert.equal(await find("#liveBoard [data-square]").count(),64);
    await visible("#myTime.running");
    const initial=await find("#myTime").textContent();
    await page.waitForFunction(previous=>document.querySelector("#myTime").textContent!==previous,initial);
    assert.match(await find("#rules").innerText(),mobile?/Rated/:/Casual/);
    await fits("Live board");
    for(let i=0;i<line.length;i+=2){
      phase="move "+line[i];
      await visible("#myTime.running");
      const [from,to]=[line[i].slice(0,2),line[i].slice(2)];
      if(i===line.length-1)await require("./play117.cjs").watchMate(page);
      await press(square(from));
      await visible('#liveBoard [data-square="'+to+'"].legal');
      await press(square(to));
      if(i===line.length-1)break;
      // The synthetic opponent replies on the next server read. Wait for
      // the actual piece to arrive, not just the optimistic local preview.
      const target=line[i+1].slice(2);
      await visible('#liveBoard [data-square="'+target+'"].black.last');
      await visible("#myTime.running");
      if(i===0){
        phase="restore active game";
        await open();
        await visible("body.member94:not(.locked81) #match #myTime.running");
        assert.ok(restored,"Active game was not recovered from the lobby");
        assert.equal(await square("e4").getAttribute("data-piece-signature"),"wp");
        assert.equal(await square("e5").getAttribute("data-piece-signature"),"bp");
      }
    }
    phase="checkmate";
    await visible("#mateResult[open] .reviewAction");
    assert.equal(await find("#mateResult").getAttribute("data-outcome"),"win");
    assert.match(await find("#mateReason").innerText(),/Checkmate/);
    await require("./play117.cjs").verifyMate(page);
    assert.equal(await square("e1").locator(".mateCrown").count(),1);
    assert.equal(await find("#match output.running").count(),0);
    assert.equal(await find("#mateResult [data-second97]").count(),1);
    assert.equal(await page.evaluate(()=>window.inMatch),false);
    assert.deepEqual(sent,["e2e4","d1h5","f1c4","h5f7"]);
    assert.equal(queued,1);assert.ok(reads>=4);assert.ok(board.isCheckmate());
    phase="review";
    if(mobile){
      await find("#mateResult").getByRole("button",{name:"View board"}).click();
      const report=find("#gameActions [data-fair126]");
      page.once("dialog",d=>d.accept());
      await report.click();
      await report.filter({hasText:"Report sent"}).waitFor();
      assert.ok(await report.isDisabled());
      await find("#gameActions").getByRole("button",{name:"Review game",exact:true}).click();
    }else{
      assert.equal(await find("#gameActions [data-fair126]").count(),0);
      await find("#mateResult .reviewAction").click();
    }
    await visible("#gameReview #reviewWorkspace");
    assert.equal(await find("#trainingSide").inputValue(),"w");
    assert.match(await find("#reviewPGN").inputValue(),/Qxf7#/);
    assert.deepEqual(errors,[]);
    console.log("OK synthetic match",width,mobile?"rated touch":"casual mouse","queue practice, clock, restore, mate, review");
  }catch(e){
    console.error("Match fixture failed",{phase,width,moves,calls:calls.slice(-15),errors,
      screen:(await find("body").innerText().catch(()=>"")).slice(0,540)});
    throw e;
  }finally{await ctx.close()}
};
