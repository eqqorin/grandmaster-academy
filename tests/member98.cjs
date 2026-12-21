// Called by the local CI server in site97.cjs. No browser profile, session,
// progress or service is shared with a real Academy player.
const assert=require("node:assert/strict");

module.exports=async function member98(browser,baseURL,width,setupOnly=""){
  const origin=new URL(baseURL).origin;
  assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin),"Member test requires the local static server");
  const mobile=width<721, firstVisit=!!setupOnly||!mobile;
  const context=await browser.newContext({
    viewport:{width,height:mobile?844:900},locale:"en-US",reducedMotion:"reduce",serviceWorkers:"block"
  });
  const user={id:"11111111-2222-4333-8444-555555555555",email:"fixture@example.invalid"};
  const handle="TestKnight", profile={name:handle,mine:true,font:"classic",bio:"",badge:"",clean:0,revision:1};
  const session={access_token:"local-test-member",refresh_token:"local-test-refresh",user,
    expires_at:Math.floor(Date.now()/1000)+3600};
  const mate=["e2e4","e7e5","d1h5","b8c6","f1c4","g8f6","h5f7"];
  const rated={id:"00000000-0000-4000-8000-000000000001",rated:true,side:"b",opponent:"RookCheck",
    seconds:600,inc:0,pool:"Rapid",stamp:"2026-10-05T15:00:00Z",moves:mate,result:"1-0",reason:"Checkmate"};
  const casual={...rated,id:"00000000-0000-4000-8000-000000000002",opponent:"CasualFriend",side:"w",
    kind:"friend",rated:false,moves:["d2d4","d7d5"],result:"1/2-1/2",reason:"Agreement",stamp:"2026-10-04T15:00:00Z"};
  const games=[rated,casual,{...casual,id:"cancel",reason:"Aborted",opponent:"AbortedGame"},
    {...casual,id:"bot",kind:"bot",opponent:"PracticeOpponent"}];
  const history=games.map(({side,moves,...row})=>({...row,white:side==="w"}));
  let member=firstVisit?null:handle,progress=null,logouts=0,phase="setup";
  const errors=[],calls=[],modes=[];
  let betaStatus=null, betaFull=setupOnly==="full";
  let failBetaOnce="";
  const betaRequest={device:"iPhone",level:"Beginner",reason:"Try puzzles after a match."};
  const challengeActions=[];
  let challenge={id:"rook1",fen:"4r1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1",rating:800,difficulty:790,
    ticket:"first",seq:0,path:[],ordinal:1,done:false,attempts:0,streak:0,solved:0};
  const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,PUT,OPTIONS",
    "access-control-allow-headers":"authorization,apikey,content-type","content-type":"application/json",
    "cache-control":"no-store"};
  await context.routeWebSocket("**/*",socket=>socket.close());
  await context.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin)return route.continue();
    if(url.protocol!=="https:"||!url.hostname.endsWith(".supabase.co"))return route.abort();
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    const body=req.postDataJSON()||{},endpoint=url.pathname.split("/").at(-1);
    const send=(data,status=200)=>route.fulfill({status,headers,body:JSON.stringify(data)});
    calls.push(endpoint+(body.op?"."+body.op:""));
    try{
      if(endpoint==="settings")return send({external:{google:setupOnly==="google"}});
      if(endpoint==="academy_beta_status100")return send({state:betaFull?"full":"open"});
      if(endpoint==="signup"){
        assert.equal(setupOnly,"email");
        assert.equal(url.searchParams.get("redirect_to"),baseURL);
        assert.equal(body.email,user.email);
        return send({user,session:null});
      }
      if(endpoint==="authorize"){
        assert.equal(setupOnly,"google");
        assert.equal(url.searchParams.get("provider"),"google");
        assert.equal(url.searchParams.get("redirect_to"),baseURL);
        return route.fulfill({contentType:"text/html",body:
          '<!doctype html><a href="'+baseURL+'?code=fixture-code">Return to Academy</a>'});
      }
      if(endpoint==="token"){
        if(setupOnly==="google"){
          assert.equal(url.searchParams.get("grant_type"),"pkce");
          assert.equal(body.auth_code,"fixture-code");
          assert.ok(body.code_verifier);
        }else{
          assert.equal(url.searchParams.get("grant_type"),"password");
          assert.equal(body.email,user.email);
        }
        return send(session);
      }
      if(["user","logout","academy_membership","academy_first_profile","academy_progress",
          "save_academy_v81","academy_game_log","academy_card","academy-public"].includes(endpoint)){
        assert.equal(req.headers().authorization,"Bearer "+session.access_token,"Missing local member session on "+endpoint);
      }
      switch(endpoint){
        case "user":return send(user);
        case "logout":logouts++;return send({});
        case "academy_membership":return send({verified:true,handle:member});
        case "academy_admin_summary":
          return send(firstVisit ? null : {online:1,members:1,playing:0,waiting:0,accounts:1,
            profiles:1,saved:1,newAccounts:1,synced:1,regions:{},results:{today:0,total:0,rated:0,draws:0,mates:0,timeouts:0}});
        case "academy_beta100":{
          assert.equal(req.headers().authorization,"Bearer "+session.access_token);
          const {op,payload}=body;
          if(op===failBetaOnce){
            failBetaOnce="";
            return send({message:"Temporary interruption"},503);
          }
          if(op==="apply"){
            assert.ok(firstVisit && !betaStatus);
            assert.deepEqual(payload,betaRequest);
            betaStatus="pending";
          }
          if(op==="accept"){
            assert.ok(!firstVisit && !betaFull);
            assert.equal(payload.id,"local-application");
            betaFull=true;
          }
          const total=betaFull?{state:"full",accepted:10,remaining:0}:{state:"open",accepted:9,remaining:1};
          if(op==="mine" || op==="apply")return send({state:total.state,status:betaStatus,eligible:firstVisit&&!betaStatus&&!betaFull});
          assert.ok(!firstVisit && ["admin","accept"].includes(op));
          return send({...total,capacity:10,pending:betaFull?0:1,entries:[
            {...betaRequest,handle:"NewKnight",id:"local-application",status:betaFull?"accepted":"pending"}
          ]});
        }
        case "academy_first_profile":
          assert.equal(member,null);
          assert.deepEqual(body,{player_name:handle,starting_rating:800});
          member=handle;
          return send(true);
        case "academy_progress":return send(progress?[progress]:[]);
        case "save_academy_v81":{
          assert.equal(body.expected,progress?.revision||0,"Wrong cloud revision");
          assert.ok(body.snapshot["gm-study"]?.wins,"Study records missing from sync");
          assert.doesNotMatch(JSON.stringify(body.snapshot),/local-test-member|local-test-refresh|gm-auth-tab-v1/);
          progress={payload:body.snapshot,revision:body.expected+1,modified:new Date().toISOString()};
          return send(progress.revision);
        }
        case "academy_card":
          if(body.action==="save"){
            assert.equal(body.expected,profile.revision);
            profile.bio=body.about;profile.font=body.face;profile.revision++;
          }
          return send(profile);
        case "academy_flags":return send({[handle]:"US"});
        case "academy_room96":return send({items:[],slot:1});
        case "academy_region":return send({code:"US"});
        case "academy_challenge":{
          assert.equal(req.headers().authorization,"Bearer "+session.access_token);
          if(body.action)challengeActions.push(body.action);
          if(body.action==="move"){
            assert.equal(body.run_id,challenge.ticket);
            assert.equal(body.revision,challenge.seq);
            challenge=body.move_uci==="e8e1" ?
              {...challenge,verdict:"solved",done:true,seq:challenge.seq+1,path:["e8e1"],solved:1,streak:1} :
              {...challenge,verdict:"miss",seq:challenge.seq+1,attempts:1};
          }else if(body.action==="next"){
            assert.equal(challenge.done,true);
            assert.equal(body.revision,challenge.seq);
            challenge={...challenge,id:"rook2",fen:"6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
              ordinal:2,seq:0,done:false,path:[],ticket:"second",verdict:""};
          }
          return send(challenge);
        }
        case "academy_game_log":{
          const mode=body.mode;
          modes.push(mode);
          assert.ok(["","casual","rated"].includes(mode));
          return send({games:games.filter(g=>(!mode||g.rated===(mode==="rated"))&&
            g.opponent.toLowerCase().includes(body.opponent_name.toLowerCase())),more:false,trends:{}});
        }
        case "academy-public":
          if(body.op==="lobby")return send({name:handle,rating:800,active:null,history,stats:{wins:0,draws:1,games:2},leaders:[]});
          if(body.op==="read")return send({...rated,white:rated.opponent,black:handle});
          if(body.op==="social")return send({me:handle,items:[],friends:[],requests:[],alerts:[]});
          return send({items:[],queue:[],online:0,games:2,live:0});
        default:return send({error:"No fixture for "+endpoint},403);
      }
    }catch(error){
      errors.push("Mock "+endpoint+" failed: "+error.message);
      return send({error:"Invalid test request"},400);
    }
  });

  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror",e=>errors.push(e.stack||e.message));
  const el=s=>page.locator(s);
  const visible=s=>el(s).first().waitFor({state:"visible"});
  const privateCounts=async()=>{
    const section=el("#betaMember100");
    assert.equal(await section.locator("#betaCount,.betaSpots,.betaCount100,progress,[role=progressbar]").count(),0);
    assert.doesNotMatch(await section.innerText(),/spots? left|\d+\s*(?:\/|of)\s*\d+|\d+\s+spots?\b/i);
  };
  const betaResponse=(op,status)=>page.waitForResponse(res=>
    res.url().endsWith("/rpc/academy_beta100") && res.request().method()==="POST" &&
    res.request().postDataJSON().op===op && res.status()===status
  );
  const reconnect=()=>page.evaluate(()=>window.dispatchEvent(new Event("online")));
  const go=async to=>page.goto(baseURL+to,{waitUntil:"domcontentloaded"});
  const mounted=async id=>{
    await visible("body.member94:not(.locked81) #"+id);
    assert.equal(await page.evaluate(()=>window.academyLocalProfile),user.id);
    assert.equal(await page.locator("head script[src*='dashboard.js']").count(),1,"Expected one member template mount");
  };
  const fits=async screen=>{
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.ok(overflow<=2,screen+" overflowed by "+overflow+"px at width "+width);
  };
  const sync=async()=>{
    await page.waitForFunction(()=>/automatically saved|synced to cloud/i.test(document.querySelector("#cloudInfo").textContent));
    assert.ok(progress?.revision>0,"Expected an acknowledged cloud revision");
  };
  try{
    phase="guest history";
    await go("?go=journal84");
    await el("#journalStatus84").filter({hasText:/Sign in/i}).waitFor({state:"visible"});
    assert.equal(modes.length,0,"Guests must not request private game logs");

    // Both providers are intercepted locally. Exercise the site's return routes
    // without sending a real email or visiting a real provider.
    if(setupOnly==="google"){
      phase="Google signup and callback";
      await go("?join=1");
      await el("#google").click();
      await page.getByRole("link",{name:"Return to Academy"}).click();
    }else{
      if(setupOnly==="email"){
        phase="register and return from email verification";
        await go("?join=1");
        await el("#email").fill(user.email);
        await el("#playerPassword").fill("only-a-local-fixture");
        await el("#registerPlayer").click();
        await el("#cloudInfo").filter({hasText:"Check your inbox"}).waitFor({state:"visible"});
        assert.equal(await el("#playerPassword").inputValue(),"");
        assert.ok(!calls.includes("academy_beta100.mine"));
        await go("#access_token=local-test-email&type=signup");
        await el("#cloudInfo").filter({hasText:"Email link opened"}).waitFor({state:"visible"});
        assert.equal(new URL(page.url()).hash,"");
      }else await go("?account=1");
      phase="password sign-in";
      await el("#email").fill(user.email);
      await el("#playerPassword").fill("only-a-local-fixture");
      await el("#passwordLogin").click();
    }
    if(firstVisit){
      phase="first profile";
      await visible("#welcome81[open]");
      await el("#name81").fill(handle);
      await el('#profile81 input[value="800"]').check();
      const submit=()=>el('#profile81 button[type="submit"]').click();
      if(setupOnly==="open"){
        // Background the mobile tab while the profile is saved, then interrupt
        // the first availability check. Neither event should lose the offer.
        if(mobile){
          await page.evaluate(()=>{
            Object.defineProperty(document,"hidden",{value:true,configurable:true});
            document.dispatchEvent(new Event("visibilitychange"));
          });
          await submit();
          await mounted("home");
          assert.ok(!calls.includes("academy_beta100.mine"));
        }
        phase="first beta check unavailable, then reconnect";
        failBetaOnce="mine";
        await Promise.all([betaResponse("mine",503),mobile ? page.evaluate(()=>{
          delete document.hidden;
          document.dispatchEvent(new Event("visibilitychange"));
        }) : submit()]);
        await mounted("home");
        await Promise.all([betaResponse("mine",200),reconnect()]);
      }else await submit();
    }
    phase="automatic beta application after first verified profile";
    if(firstVisit && !betaFull){
      await visible("#betaApply100");
      await mounted("account");
      assert.equal(await el("#betaApply100").count(),1);
      await privateCounts();
      assert.ok(!calls.includes("academy_beta100.apply"),"Opening must not submit the form");
      await fits("Automatic beta application");
      await el("#betaApply100 [data-op=skip]").click();
    }
    phase="member template and initial cloud sync";
    await mounted("home");
    await sync();
    assert.equal(member,handle);
    assert.ok(calls.includes("user")&&calls.includes("academy_membership"),"Session was not verified after sign-in");
    if(setupOnly){
      assert.ok(calls.includes("academy_beta100.mine"));
      assert.ok(!calls.includes("academy_beta100.apply"));
      assert.equal(await el("#betaApply100").count(),0);
      assert.deepEqual(errors,[]);
      console.log("BETA PROFILE PASS",width,setupOnly);
      return;
    }
    await el("#user78").filter({hasText:handle}).waitFor({state:"visible"});
    if(firstVisit)await el("#skip84").click();
    await visible("#recent78 .history80");
    assert.equal(await el("#recent78 .history80").count(),2);
    assert.doesNotMatch(await el("#recent78").innerText(),/AbortedGame|PracticeOpponent/);
    await fits("Member dashboard");

    phase="match history and filters";
    await el("#findGames84").click();
    await visible("#matches84 .second97");
    assert.equal(await el("#matches84 .journalRow88").count(),2);
    assert.doesNotMatch(await el("#matches84").innerText(),/AbortedGame|PracticeOpponent/);
    for(const [mode,opponent] of [["casual",casual.opponent],["rated",rated.opponent]]){
      await el("#mode84").selectOption(mode);
      await el("#matches84 .journalRow88").filter({hasText:opponent}).waitFor({state:"visible"});
      assert.equal(modes.at(-1),mode,"Selection did not issue the matching search");
      assert.equal(await el("#matches84 .journalRow88").count(),1);
    }
    await fits("Member history");
    phase="member review";
    await el("#matches84 button[data-score=L]").click();
    await visible("#gameReview");
    assert.equal(await el("#trainingSide").inputValue(),"b");
    assert.match(await el("#reviewPGN").inputValue(),/Qxf7#/);
    await page.waitForFunction(()=>document.querySelector("#reviewStatus").textContent.includes("Review complete"),null,{timeout:35000});
    await el("#gameReview [data-go=journal84]").first().click();
    await el("#matches84 .second97").first().click();
    await visible("#second97 .sc-panel select");
    await fits("Member Second Chance");

    phase="member coach memory and weekly report";
    const reviewed=snapshot=>snapshot?.training85?.memory85?.find(g=>
      g.side==="b"&&g.moves===mate.join(" ")&&g.coach99);
    if(!reviewed(progress?.payload)){
      await page.waitForResponse(res=>res.url().endsWith("/rpc/save_academy_v81")&&res.status()===200&&
        !!reviewed(res.request().postDataJSON()?.snapshot),{timeout:20000});
    }
    const savedReview=reviewed(progress.payload);
    assert.equal(savedReview.all.n,3,"Coach should remember Black's three moves only");
    assert.deepEqual(savedReview.coach99.problem?.slice(0,2),[3,"Nf6"]);
    assert.ok(savedReview.blunders>=1);
    await page.waitForFunction(n=>document.querySelector("#revision").textContent.startsWith("Cloud revision "+n+" "),progress.revision);
    await go("?go=coach");
    await mounted("coach");
    await sync();
    await visible("#coachWorkout99");
    assert.match(await el("#coach99 h3").innerText(),/1 review.*3 moves/);
    await el("#coachWeek99 > summary").click();
    await visible("#coachWeek99 table");
    const metric=label=>el("#coachWeek99 tr").filter({hasText:label}).locator("td").last().innerText();
    assert.equal(await metric("Reviews"),"1");
    assert.equal(await metric("Blunders / 100 moves"),String(Number((100*savedReview.blunders/3).toFixed(1))));
    await el("#coachOpenings99 > summary").click();
    await visible("#coachOpenings99 .opening99 button");
    const opening=await el("#coachOpenings99 .opening99").innerText();
    assert.match(opening,/Black/);
    assert.match(opening,/0W 0D 1L/);
    assert.match(opening,/Nf6.*Stockfish preferred/);
    await fits("Member coach reports");
    phase="member tracked skill and personalized workout";
    await Promise.all([
      page.waitForResponse(res=>res.url().endsWith("/rpc/save_academy_v81")&&res.status()===200&&
        res.request().postDataJSON()?.snapshot?.training85?.follow99?.sources?.includes(savedReview.source),{timeout:20000}),
      el("#coachFollow99 button").click()
    ]);
    assert.ok(progress.payload.training85.follow99.missed>=1);
    assert.match(await el("#coachFollow99").innerText(),/Baseline.*Waiting for matching moves/);
    await page.waitForFunction(n=>document.querySelector("#revision").textContent.startsWith("Cloud revision "+n+" "),progress.revision);
    await el("#coachWorkout99").click();
    await visible("#lab #studyBoard button");
    assert.match(await el("#battleBanner").innerText(),/Coach memory.*[23] remaining/);
    await fits("Member coach workout");

    phase="member settings, progress and cloud persistence";
    await go("?go=settings");
    await mounted("settings");
    await sync();
    await el("#layout84").selectOption("Advanced");
    await el("#goal84").selectOption("3");
    await page.waitForResponse(res=>res.url().endsWith("/rpc/save_academy_v81")&&res.status()===200&&
      res.request().postDataJSON()?.snapshot?.training85?.goal==="3",{timeout:7000});
    await fits("Member settings");
    await go("?go=progress");
    await mounted("progress");
    await sync();
    const road=el('#path97 select[aria-label="Training goal in Elo"]');
    const revision=progress.revision;
    await Promise.all([
      page.waitForResponse(res=>res.url().endsWith("/rpc/save_academy_v81")&&res.status()===200&&
        res.request().postDataJSON()?.snapshot?.training85?.dna97?.goal===2000),
      road.selectOption("2000")
    ]);
    await page.waitForFunction(()=>document.querySelector("#path97 h3")?.textContent.includes("2000"));
    assert.ok(progress.revision>revision,"Missing new cloud revision after DNA goal change");
    await page.waitForFunction(n=>document.querySelector("#revision").textContent.startsWith("Cloud revision "+n+" "),progress.revision);
    const meta=progress.payload.training85;
    assert.equal(meta?.layout,"Advanced");
    assert.equal(meta?.goal,"3");
    assert.equal(meta?.dna97?.goal,2000,"Training goal not present in the acknowledged save");
    await go("?go=settings");
    await mounted("settings");
    assert.equal(await el("#layout84").inputValue(),"Advanced");
    assert.equal(await el("#goal84").inputValue(),"3");

    phase="signed-in Double Take first attempt and recovery";
    await go("?go=double97&pair=1");
    await mounted("double97");
    await sync();
    const answer=async (board,expected)=>{
      await Promise.all([
        page.waitForResponse(res=>res.url().endsWith("/rpc/save_academy_v81")&&res.status()===200&&
          res.request().postDataJSON()?.snapshot?.training85?.double99?.["1"]===expected),
        el("#double97 .dtOptions button").nth(board).click()
      ]);
      assert.equal(progress.payload.training85.double99["1"],expected);
    };
    await answer(0,"miss");
    await go("?go=double97&pair=1");
    await mounted("double97");
    await sync();
    assert.match(await el("#double97 .dtCount").innerText(),/1 \/ 24/);
    assert.match(await el("#double97 .dtScore").innerText(),/^0 right/);
    await answer(1,"fixed");
    await fits("Member Double Take");

    phase="signed-in daily challenge";
    await go("puzzle/");
    const square=s=>el('#board [data-square="'+s+'"]');
    await visible("#board [data-square=e8]");
    await square("e8").click();await square("e7").click();
    await el("#feedback").filter({hasText:/Try another move/}).waitFor();
    assert.equal(await el("[data-previous97]").isVisible(),false);
    await square("e8").click();await square("e1").click();
    await el("h1").filter({hasText:"Challenge 2"}).waitFor();
    assert.deepEqual(challengeActions,["open","move","move","next"]);
    await el("[data-previous97] button").click();
    await visible("#pa97board");
    assert.match(await el("#pa97moves").innerText(),/Re1#/);
    await el("#pa97close").click();
    assert.match(await el("#side").innerText(),/White to move/);
    await fits("Member daily");

    phase="profile save and logout";
    await go("?account=1");
    await mounted("account");
    await sync();
    phase="verified beta applicant and administrator";
    if(firstVisit){
      await visible("#betaApply100");
      await privateCounts();
      for(const field of ["device","level"])await el("#betaApply100 [name="+field+"]").selectOption(betaRequest[field]);
      await el("#betaApply100 textarea").fill(betaRequest.reason);
      const draftIntact=async()=>{
        await visible("#betaApply100");
        for(const [field,value] of Object.entries(betaRequest))
          assert.equal(await el("#betaApply100 [name="+field+"]").inputValue(),value,"Lost beta "+field);
      };
      const apply=async()=>{
        page.once("dialog",d=>d.accept());
        await el("#betaApply100 button[type=submit]").click();
      };
      phase="beta draft survives a failed availability refresh";
      failBetaOnce="mine";
      await Promise.all([betaResponse("mine",503),reconnect()]);
      await visible("#betaMember100 [data-op=mine]");
      await draftIntact();
      phase="beta draft survives a failed submission and status recheck";
      failBetaOnce="apply";
      await Promise.all([betaResponse("apply",503),betaResponse("mine",200),apply()]);
      await el("#betaMember100").filter({hasText:"Please try submitting again"}).waitFor({state:"visible"});
      await draftIntact();
      assert.equal(betaStatus,null);
      assert.equal(calls.filter(op=>op==="academy_beta100.apply").length,1);
      phase="explicit beta submission retry";
      await apply();
      await el("#betaMember100").filter({hasText:"Application received"}).waitFor({state:"visible"});
      assert.equal(await el("#betaApply100").count(),0);
      await privateCounts();
      assert.ok(await el("#adminPanel").isHidden());
    }else{
      await el("#adminPanel > summary").click();
      await visible("#betaAdmin100 [data-op=accept]");
      const counter=el("#betaAdmin100 .betaCount100");
      assert.match(await counter.innerText(),/1 spot left/);
      assert.match(await counter.innerText(),/9 of 10 approved/);
      assert.equal(await counter.locator("progress").getAttribute("value"),"9");
      await fits("Admin beta queue");
      page.once("dialog",d=>d.accept());
      await el("#betaAdmin100 [data-op=accept]").click();
      await el("#betaAdmin100").filter({hasText:"All spots filled"}).waitFor({state:"visible"});
      assert.match(await counter.innerText(),/10 of 10 approved/);
      assert.equal(await counter.locator("progress").getAttribute("value"),"10");
      assert.equal(await el("#betaAdmin100 :is([data-op=accept],[data-op=open])").count(),0);
      await el("#adminPanel > summary").click();
    }
    phase="profile save and logout";
    await el("#custom82 > summary").click();
    await visible("#bio82");
    assert.equal(await el("#nickname82").innerText(),handle);
    await el("#bio82").fill("Practice endgames");
    await el("#save82").click();
    await el("#notice82").filter({hasText:"Profile saved."}).waitFor({state:"visible"});
    assert.equal(profile.bio,"Practice endgames");
    await fits("Member profile");
    await el("#logout").click();
    await visible("#passwordLogin");
    assert.equal(logouts,1);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem("gm-auth-tab-v1")),null);
    await go("?go=journal84");
    await el("#journalStatus84").filter({hasText:/Sign in/i}).waitFor({state:"visible"});
    assert.equal(await el("#matches84 .journalRow88").count(),0,"Signed-out history retained member results");
    assert.deepEqual(errors,[]);
    console.log("OK local member flow",width,firstVisit?"new profile":"returning member");
  }catch(error){
    const state=await page.evaluate(()=>({
      body:document.body.className,cloud:document.querySelector("#cloudInfo")?.textContent,
      visible:document.querySelector("main > section:not(.hidden)")?.id,
      text:document.body.innerText.slice(0,540)
    })).catch(()=>({}));
    console.error("Member fixture failed",{phase,width,state,calls:calls.slice(-20),errors});
    throw error;
  }finally{await context.close()}
};
