// Called by the local CI server in site97.cjs. No browser profile, session,
// progress or service is shared with a real Academy player.
const assert=require("node:assert/strict");

module.exports=async function member98(browser,baseURL,width,setupOnly=""){
  const origin=new URL(baseURL).origin;
  assert.ok(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin),"Member test requires the local static server");
  const tester=setupOnly==="tester", manager=setupOnly==="manager", paidTest=tester||manager;
  const mobile=width<721, firstVisit=!manager&&(!!setupOnly||!mobile);
  const context=await browser.newContext({
    viewport:{width,height:mobile?844:900},locale:"en-US",reducedMotion:"reduce",serviceWorkers:"block"
  });
  if(mobile&&setupOnly==="google")await context.addInitScript(()=>{
    Object.defineProperty(navigator,"standalone",{value:true,configurable:true});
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
  const growth=require("./growth115.cjs")(handle,!firstVisit);
  const admin116=require("./admin116.cjs")();
  const club117=require("./club117.cjs")(handle,!firstVisit);
  const storedDMs=[],lobby112=[];
  let holdPost;
  let pinned=null, muted=false;
  function react113(items,payload){
    const item=items.find(row=>row.id===payload.id);
    assert.ok(item,"Reaction must reference an existing message");
    assert.ok(["👍","❤️","😂","🔥","♟️"].includes(payload.emoji));
    item.reactions=item.reactions?.some(r=>r.mine&&r.emoji===payload.emoji)
      ? [] : [{emoji:payload.emoji,n:1,mine:true}];
  }
  let onlineTotal=7, automaticFriend=false, welcomeReads=0;
  const welcome={sender:"Eqqo",body:"Hey "+handle+", welcome to Grandmaster Academy! ♟",sent:new Date().toISOString(),unread:true};
  let betaStatus=null, betaFull=setupOnly==="full";
  let failBetaOnce="",betaUnavailable=false;
  const betaRequest={device:"iPhone",level:"Beginner",reason:"Try puzzles after a match."};
  const feedback="The <review> was helpful, but I'd change the menu.";
  const title=mobile?"Royal Scout":"First Knight", reference="LOCAL104TESTONLY";
  const destination=tester?user.email:"tester@example.invalid";
  const test={stage:"active",game:false,review:false,puzzles:0,feedback:null,title:null};
  const reward=()=>({...test,
    email:(tester&&test.stage==="active")||(manager&&test.stage==="sending")?destination:null,
    reference:manager&&test.stage==="paid"?reference:null
  });
  const yt={day:"2026-12-21",owner:false,previous:false,leaders:[],cards:[{slot:1,state:"ready"}]};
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
      if(endpoint==="academy_club117"){
        assert.equal(req.headers().authorization,"Bearer "+session.access_token);
        return send(club117.rpc(body));
      }
      if(endpoint==="academy_fair126"){
        assert.ok(!firstVisit);
        assert.equal(req.headers().authorization,"Bearer "+session.access_token);
        return send(admin116.fair(body));
      }
      if(Object.hasOwn(growth.rpc,endpoint)){
        assert.equal(req.headers().authorization,"Bearer "+session.access_token);
        return send(growth.rpc[endpoint](body));
      }
      if(endpoint==="youtube106"){
        const {op,payload}=body;
        if(op==="start")yt.cards=[{slot:1,state:"playing",remaining:30000,moves:[],fen:require("../assets/problems.json")[0][1]}];
        if(op==="move"){
          assert.equal(payload.uci,"d5g2");
          yt.cards[0]={...yt.cards[0],state:"solved",moves:["d5g2"],ms:3800};
          yt.leaders=[{mine:true,place:1,handle,solved:1,total:3800}];
        }
        if(op==="post"){
          assert.ok(yt.owner&&payload.id&&[1,2,3].includes(payload.slot));
          assert.equal(payload.day,yt.day);
          const puzzle=require("../assets/problems.json").find(p=>p[0]===payload.id);
          assert.ok(puzzle);
          assert.ok(!yt.cards.some(c=>c.slot===payload.slot || c.id===payload.id || c.fen===puzzle[1]));
          yt.cards.push({slot:payload.slot,state:"preview",id:puzzle[0],fen:puzzle[1],moves:puzzle[2]});
        }
        return send(yt);
      }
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
        if(body.refresh_token){
          assert.equal(body.refresh_token,session.refresh_token);
          return send(session);
        }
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
          return send(firstVisit ? null : {online:37,members:34,playing:4,waiting:0,accounts:152,
            profiles:149,saved:130,newAccounts:11,synced:53,regions:{US:96,GB:30,CA:20},
            results:{today:86,total:4321,rated:2480,draws:140,mates:1079,timeouts:132}});
        case "sprint_flags":return send([]);
        case "academy-discord":
          assert.ok(!firstVisit);
          assert.deepEqual(body,{action:"status"},"Opening Tools should only read Discord channels");
          return send({channels:["announcements","daily-puzzles"]});
        case "academy_beta100":{
          assert.equal(req.headers().authorization,"Bearer "+session.access_token);
          const {op,payload}=body;
          if(op==="title")return send({title:tester&&test.stage==="paid"?title:null});
          if(betaUnavailable&&op==="mine")return send({message:"Temporary interruption"},503);
          if(op===failBetaOnce){
            failBetaOnce="";
            return send({message:"Temporary interruption"},503);
          }
          if(op==="apply"){
            assert.ok(firstVisit && !betaStatus);
            assert.deepEqual(payload,paidTest?{...betaRequest,consent:"yes"}:betaRequest);
            betaStatus="pending";
          }
          if(op==="review"){
            if(!tester)return send({});
            assert.equal(betaStatus,"accepted");
            assert.equal(test.game,true);
            assert.deepEqual(payload,{id:casual.id});
            test.review=true;
            return send({});
          }
          if(op==="challenge"){
            assert.ok(tester&&betaStatus==="accepted"&&test.review&&test.puzzles===4);
            challengeActions.push(payload.action);
            if(payload.action!=="open"){
              assert.deepEqual(payload,{action:"move",run_id:challenge.ticket,revision:0,move_uci:"e8e1"});
              challenge={...challenge,verdict:"solved",done:true,seq:1,path:["e8e1"],solved:1,streak:1};
              test.puzzles++;
            }
            return send({...challenge,playtestCount:test.puzzles});
          }
          if(op==="feedback"){
            assert.ok(tester&&betaStatus==="accepted"&&test.game&&test.review&&test.puzzles===5);
            assert.equal(test.stage,"active");
            assert.deepEqual(payload,{feedback,title,email:destination,confirm:true});
            Object.assign(test,{stage:"review",feedback,title});
          }
          if(op==="accept"){
            assert.ok(!firstVisit && !betaFull);
            assert.equal(payload.id,"local-application");
            betaFull=true;
          }
          const total=betaFull?{state:"full",accepted:10,remaining:0}:{state:"open",accepted:9,remaining:1};
          if(["mine","apply","feedback"].includes(op))return send({
            state:total.state,status:betaStatus,eligible:firstVisit&&!betaStatus&&!betaFull,
            ...(paidTest?{paidTest:true}:{}),...(tester&&betaStatus==="accepted"?{test:reward()}:{})
          });
          assert.ok(!firstVisit);
          if(!["admin","accept"].includes(op)){
            assert.ok(manager&&betaFull);
            const steps={approve_reward:["review","ready"],begin_payout:["ready","sending"],record_paid:["sending","paid"]};
            assert.ok(Object.hasOwn(steps,op),"Unexpected operation "+op);
            assert.equal(test.stage,steps[op][0]);
            assert.deepEqual(payload,{id:"local-application",...(op==="record_paid"?{reference,confirm:true}:{})});
            test.stage=steps[op][1];
            // Simulate losing the server's response after a committed record.
            // The UI must reconcile this through a read, not another write.
            if(op==="record_paid")return send({message:"Interrupted after save"},503);
          }
          return send({...total,capacity:10,pending:betaFull?0:1,...(manager?{paidTest:true}:{}),entries:[
            {...betaRequest,handle:"NewKnight",id:"local-application",status:betaFull?"accepted":"pending",
              ...(manager&&betaFull?{test:reward()}:{})}
          ]});
        }
        case "academy_match85":return send({available:["Eqqo"],waits:[],allow:false});
        case "academy_chat112":
        case "academy_chat113":{
          assert.equal(req.headers().authorization,"Bearer "+session.access_token);
          const {op,payload}=body;
          if(op==="unread")return send({unread:0,latest:null});
          if(op==="muted")return send({items:muted?[{handle:"Eqqo"}]:[]});
          if(op==="mute"){muted=payload.muted;return send({muted});}
          const friend={handle:"Eqqo",founder:true,status:"online",avatar:null,game:null,muted,friend:true};
          if(op==="person")return send({...friend,rating:800,region:"US"});
          if(op==="inbox")return send({items:[{...friend,unread:0,preview:"Welcome",sent:welcome.sent}],unread:0});
          if(op==="typing"){
            assert.equal(payload.handle,"Eqqo");
            assert.equal(typeof payload.active,"boolean");
            assert.deepEqual(Object.keys(payload).sort(),["active","handle"],"Draft text must stay on the device");
            return send({ok:true});
          }
          if(["thread","dm","react_dm"].includes(op)){
            assert.ok(automaticFriend);
            assert.equal(payload.handle,"Eqqo");
            if(op==="dm"&&!storedDMs.some(m=>m.id===payload.nonce))
              storedDMs.push({id:payload.nonce,kind:payload.kind,body:payload.body,ref:payload.ref,sent:new Date().toISOString(),mine:true,read:false,reactions:[]});
            if(op==="react_dm"){
              react113(storedDMs,payload);
              // The mock recipient has read the message by the next exchange.
              for(const dm of storedDMs)dm.read=true;
            }
            return send({...friend,items:[{kind:"welcome",id:"welcome",body:welcome.body,sent:welcome.sent,mine:false},...storedDMs],
              typing:!muted&&!storedDMs.length,unread:0,latest:null});
          }
          const room=payload.room||"global";
          if(op==="post"&&holdPost)await holdPost;
          if(op==="pin")pinned={handle,body:payload.body,sent:new Date().toISOString()};
          if(op==="unpin")pinned=null;
          if(op==="post"&&!lobby112.some(row=>row.id===payload.nonce))
            lobby112.push({...payload,room,id:payload.nonce,handle,mine:true,founder:true,reactions:[],sent:new Date().toISOString()});
          if(op==="remove"){
            const index=lobby112.findIndex(a=>a.id===payload.id&&a.room===room);
            assert.ok(index>=0,"Remove must target a message in the selected room");
            lobby112.splice(index,1);
          }
          const items=lobby112.filter(row=>row.room===room);
          if(op==="react_lobby")react113(items,payload);
          return send({room,slot:1,items,admin:true,pin:pinned});
        }
        case "academy_welcome111":
          assert.equal(req.headers().authorization,"Bearer "+session.access_token);
          assert.deepEqual(Object.keys(body),["mark_read"]);
          if(!automaticFriend)return send(null);
          if(body.mark_read){welcome.unread=false;welcomeReads++;}
          return send(welcome);
        case "academy_first_profile":
          assert.equal(member,null);
          assert.deepEqual(body,{player_name:handle,starting_rating:800});
          automaticFriend=true;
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
        case "academy_ghost124":
          assert.equal(req.headers().authorization,"Bearer "+session.access_token);
          return send({day:"2026-12-20",slot:1,personal:false,ms:22000,fen:"6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",line:["e1e8"]});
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
        case "academy-kingdom":
          if(body.op==="kingdom"&&["pulse","away"].includes(body.period))
            return send({online:onlineTotal,completed:2,active:0});
          return send({});
        case "academy-public":
          if(body.op==="contact"&&["inbox","resolve"].includes(body.task)){
            assert.ok(!firstVisit,"Only the mocked administrator can access support requests");
            assert.equal(req.headers().authorization,"Bearer "+session.access_token);
            return send(admin116.contact(body));
          }
          if(body.op==="pick"&&body.task==="insights")
            return send({participants:15,ballots:31,repeat:6,returning:8});
          if(body.op==="social"&&body.task==="activity")
            return send({named:true,scope:"hidden",availability:"active",queues:[],people:[]});
          if(body.op==="lobby")return send({name:handle,rating:800,active:null,history,stats:{wins:0,draws:1,games:2},leaders:[]});
          if(body.op==="read")return send({...rated,white:rated.opponent,black:handle});
          if(body.op==="social"&&body.task==="unfollow"){
            assert.equal(body.name,"Eqqo");
            automaticFriend=false;
            return send({ok:true});
          }
          if(body.op==="social"&&body.task==="friends")
            return send({me:handle,items:automaticFriend?[{handle:"Eqqo",friend:true,following:true,follows:true}]:[]});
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
  const usageResponse=feature=>page.waitForResponse(res=>
    res.url().endsWith("/rpc/academy_retention125") && res.request().method()==="POST" &&
    res.request().postDataJSON()?.payload?.feature===feature && res.ok());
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
  const confirmOp=async (selector,op,status=200)=>{
    page.once("dialog",dialog=>dialog.accept());
    await Promise.all([betaResponse(op,status),el(selector).click()]);
  };
  async function paidMember(){
    phase="paid application eligibility and consent";
    const form=el("#betaApply100");
    const terms=await form.innerText();
    for(const term of [/18/,/\$5/,/PayPal/i,/worldwide/i,/receive USD/i,/one paid test per person/i])assert.match(terms,term);
    assert.ok(await el("#adminPanel").isHidden());
    for(const field of ["device","level"])await form.locator("[name="+field+"]").selectOption(betaRequest[field]);
    await form.locator("textarea").fill(betaRequest.reason);
    const consent=form.locator("[name=consent]");
    assert.ok(!await consent.isChecked());
    assert.equal(await consent.evaluate(field=>field.validity.valueMissing),true);
    await consent.check();
    await confirmOp("#betaApply100 button[type=submit]","apply");
    await el("#betaMember100").filter({hasText:"Application received"}).waitFor();
    assert.equal(await form.count(),0);
    assert.equal(await el("#feedback104").count(),0);

    phase="accepted tester remains active after the last approval";
    const refresh=()=>Promise.all([betaResponse("mine",200),reconnect()]);
    betaStatus="accepted";
    betaFull=true;
    await refresh();
    await visible('#playtest104[data-stage=active] [data-op=game]');
    assert.equal(await el("#feedback104").isVisible(),false);
    await fits("Paid playtest tasks");
    test.game=true;
    await refresh();
    await visible("#playtest104 [data-op=review]");
    phase="open a real casual review with its match ID";
    await el("#playtest104 [data-op=review]").click();
    await visible("#matches84 button[data-score=D]");
    await page.evaluate(()=>window.addEventListener("playtestReview104",e=>window.reviewedTestId=e.detail.id,{once:true}));
    await Promise.all([betaResponse("review",200),el("#matches84 button[data-score=D]").click()]);
    await visible("#gameReview");
    assert.equal(await page.evaluate(()=>window.reviewedTestId),casual.id);
    assert.equal(test.review,true);

    phase="five different Daily challenges gate feedback";
    test.puzzles=4;
    await go("?account=1");
    await mounted("account");
    await visible("#playtest104 [data-op=puzzles]");
    assert.match(await el("#playtest104").innerText(),/4 of 5/);
    assert.equal(await el("#feedback104").isVisible(),false);
    const opened=usageResponse("puzzlelist");
    await el("#playtest104 [data-op=puzzles]").click();
    await opened;
    await page.waitForURL(baseURL+"puzzle/?playtest=1");
    await el("#playtestProgress").filter({hasText:"4 of 5"}).waitFor();
    const played=usageResponse("puzzles"),solved=usageResponse("completed");
    await el("#board [data-square=e8]").click();
    await el("#board [data-square=e1]").click();
    await Promise.all([played,solved]);
    await el("#playtestProgress").filter({hasText:"5 of 5"}).waitFor();
    assert.deepEqual(challengeActions,["open","move"]);
    // Block all overlapping startup refreshes until the retry UI is visible.
    betaUnavailable=true;
    await el("#playtestBack").click();
    await mounted("account");
    await visible("#betaMember100 [data-op=mine]");
    betaUnavailable=false;
    await el("#betaMember100 [data-op=mine]").click();
    await visible("#feedback104");
    const response=el("#feedback104");
    assert.ok((await response.innerText()).includes(destination));
    await response.locator("[name=feedback]").fill(feedback);
    await response.locator("select[name=title]").selectOption({label:title});
    await response.locator("[name=confirm]").check();
    await fits("Paid tester feedback");
    await confirmOp("#feedback104 [data-op=feedback]","feedback");
    await visible("#playtest104[data-stage=review]");
    assert.ok((await el("#playtest104").innerText()).includes(title));
    assert.equal(await el("#feedback104").count(),0);
    assert.equal(calls.filter(op=>op==="academy_beta100.feedback").length,1);
    for(const stage of ["ready","sending","paid"]){
      test.stage=stage;
      await refresh();
      await visible("#playtest104[data-stage="+stage+"]");
      const text=await el("#playtest104").innerText();
      assert.ok(text.includes(title));
      assert.ok(!text.includes(reference));
      assert.equal(await el("#betaMember100 [data-op=record_paid]").count(),0);
    }
    assert.match(await el("#playtest104").innerText(),/\$5 paid/i);
    await el("#myTitle86 + .playtestAward104").filter({hasText:title}).waitFor({state:"attached"});
    await fits("Tester receipt");
  }
  async function paidManager(){
    phase="admin accepts final paid tester and reviews feedback";
    await go("?account=1");
    await mounted("account");
    await el("#adminPanel > summary").click();
    const box=el("#betaAdmin100");
    const action=op=>"#betaAdmin100 [data-op="+op+"]";
    phase="admin overview, tools, inbox and keyboard navigation";
    await admin116.check(page);
    phase="admin beta and analytics dashboard, then return to manual controls";
    await growth.admin(page);
    phase="admin accepts final paid tester and reviews feedback";
    await confirmOp(action("accept"),"accept");
    await visible(".reward104[data-stage=active]");
    assert.ok(await el("#pending116").isHidden());
    assert.match(await box.innerText(),/10 of 10 approved/);
    assert.equal(await el(action("approve_reward")).count(),0);
    Object.assign(test,{stage:"review",game:true,review:true,puzzles:5,feedback,title});
    await Promise.all([betaResponse("admin",200),el(action("admin")).click()]);
    await visible(".reward104[data-stage=review]");
    const text=await box.innerText();
    assert.ok(text.includes(feedback),"Feedback must be shown as plain text");
    assert.ok(text.includes(title)&&!text.includes(destination));
    assert.equal(await el(action("record_paid")).count(),0);
    await fits("Admin feedback");
    await confirmOp(action("approve_reward"),"approve_reward");
    await visible(".reward104[data-stage=ready]");
    assert.ok(!(await box.innerText()).includes(destination));

    phase="admin confirms before manual payout and reconciles a lost response";
    page.once("dialog",d=>d.dismiss());
    await el(action("begin_payout")).click();
    assert.ok(!calls.includes("academy_beta100.begin_payout"));
    await confirmOp(action("begin_payout"),"begin_payout");
    await visible(".reward104[data-stage=sending]");
    assert.ok((await box.innerText()).includes(destination));
    const ref=box.locator("input[name=reference]");
    await ref.fill("bad");
    assert.equal(await ref.evaluate(input=>input.checkValidity()),false);
    await ref.fill(reference);
    await box.locator("[name=confirm]").check();
    await fits("Admin manual payment record");
    await confirmOp(action("record_paid"),"record_paid",503);
    await visible(".reward104[data-stage=paid]");
    assert.ok((await box.innerText()).includes(reference));
    assert.ok(!(await box.innerText()).includes(destination));
    for(const op of ["approve_reward","begin_payout","record_paid"]){
      assert.equal(calls.filter(k=>k==="academy_beta100."+op).length,1);
      assert.equal(await el(action(op)).count(),0);
    }
    await fits("Admin paid record");
  }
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
      if(mobile){
        // Return to the same installed origin with no surviving tab state.
        await page.goto(baseURL+"?account=1");
        await page.evaluate(()=>sessionStorage.clear());
        await go("?code=fixture-code");
      }else await page.getByRole("link",{name:"Return to Academy"}).click();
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
      if(tester){
        await paidMember();
        assert.deepEqual(errors,[]);
        console.log("BETA TESTER PASS",width,title,"application, review, tasks, feedback, receipt");
        return;
      }
      await el("#betaApply100 [data-op=skip]").click();
    }
    phase="member template and initial cloud sync";
    await mounted("home");
    await sync();
    assert.equal(member,handle);
    assert.ok(calls.includes("user")&&calls.includes("academy_membership"),"Session was not verified after sign-in");
    if(manager){
      await paidManager();
      assert.deepEqual(errors,[]);
      console.log("BETA MANAGER PASS",width,title,"approval, privacy, payout record, reconciliation");
      return;
    }
    if(setupOnly){
      assert.ok(calls.includes("academy_beta100.mine"));
      assert.ok(!calls.includes("academy_beta100.apply"));
      assert.equal(await el("#betaApply100").count(),0);
      assert.deepEqual(errors,[]);
      if(setupOnly==="google"||setupOnly==="email"){
        phase="Private founder welcome on first signup";
        await visible("#welcomeLink111");
        assert.equal(welcomeReads,0);
        assert.match(await el("#welcomeLink111").innerText(),/New message from Eqqo/);
        await el("#welcomeLink111").click();
        await visible("#circle .welcome111[open] p");
        await visible("#circle .social66 button:has-text('Unfollow')");
        assert.equal(await el("#circle .welcome111 p").textContent(),welcome.body);
        await el("#welcomeLink111").waitFor({state:"hidden"});
        assert.equal(welcomeReads,1);
        await fits("Friends welcome");
        if(setupOnly==="email"){
          phase="Direct messages and challenge from chat";
          await require("./mail112.cjs")(page,assert);
        }
        await el("#circle button:has-text('Refresh')").first().click();
        await visible("#circle .welcome111:not([open]) summary");
        assert.equal(welcomeReads,1);
        await el("#circle .welcome111 summary").click();
        await visible("#circle .welcome111 p");
        page.once("dialog",d=>d.accept());
        await el("#circle button:has-text('Unfollow')").click();
        await visible("#circle p:has-text('No connections yet')");
        await el("#circle .welcome111").waitFor({state:"hidden"});
        assert.ok(!automaticFriend);
        console.log("Welcome DM and unfollow passed",width,setupOnly);
      }
      if(setupOnly==="google"){
        phase="reopen YouTube challenges in another tab after Google sign-in";
        const tab=await context.newPage();
        await tab.goto(baseURL+"?go=youtube",{waitUntil:"domcontentloaded"});
        await tab.locator("#yt106[open] .yt-row").waitFor({state:"visible",timeout:15000});
        await tab.reload({waitUntil:"domcontentloaded"});
        await tab.locator("#yt106[open] .yt-row").waitFor({state:"visible",timeout:15000});
        assert.equal(await tab.evaluate(()=>window.academyLocalProfile),user.id);
        assert.equal(calls.filter(k=>k==="token").length,1);
        await tab.close();
        if(mobile){
          assert.equal(await page.evaluate(()=>localStorage.getItem("gm-oauth-pending109")),null);
          assert.match(await el("#deviceText109").textContent(),/Signed in on this Home Screen app/);
          await page.close();
          const cold=await context.newPage();
          await cold.goto(baseURL,{waitUntil:"domcontentloaded"});
          await cold.locator("body.member94:not(.locked81) #home").waitFor({state:"visible",timeout:20000});
          assert.equal(await cold.evaluate(()=>window.academyLocalProfile),user.id);
          assert.equal(calls.filter(k=>k==="token").length,1);
          await cold.close();
          console.log("Home Screen cold launch passed after all windows closed");
        }
      }
      console.log("BETA PROFILE PASS",width,setupOnly);
      return;
    }
    await el("#user78").filter({hasText:handle}).waitFor({state:"visible"});
    await require("./journey123.cjs")(page,firstVisit);
    if(firstVisit)await el("#skip84").click();
    await require("./coach124.cjs")(page,assert);
    await visible("#recent78 .history80");
    assert.equal(await el("#recent78 .history80").count(),2);
    assert.doesNotMatch(await el("#recent78").innerText(),/AbortedGame|PracticeOpponent/);
    await fits("Member dashboard");
    if(!firstVisit){
      assert.equal(await el("#welcomeLink111").isVisible(),false);
      assert.equal(welcomeReads,0);
    }
    await visible("#youtubeHome108 .ytFeed108 button[data-state=ready]");
    assert.equal(await el("#lab .ytFeed108 button").count(),1);
    assert.ok(await page.evaluate(()=>{
      const rect=id=>document.querySelector(id).getBoundingClientRect();
      const play=rect("#dashboard62 .play78"),recent=rect("#archive78");
      return recent.top>=play.bottom-1 && recent.top<rect("#focus79").top && recent.left<play.right;
    }),"Recent matches should sit below Play Online");
    assert.equal(await el("#archive78 h2").innerText(),"Recent Matches");

    phase="Dashboard, activity, archived ghost and layout preferences";
    await require("./royal124.cjs")(page,assert);
    phase="sign-in XP, title, avatar frame, invitations and Weekly Cup";
    await growth.player(page);
    if(!firstVisit){
      phase="training, friend rivalries and live session scheduling";
      await club117.check(page);
    }

    phase="Lobby actions must fit outside the message rail";
    if(mobile)await el("#showLobby96").click();
    await el("#say96").fill("Hello gamers");
    phase="Lobby draft survives offline and refresh waits for the covering dialog";
    await el("#send112:enabled").waitFor();
    await el("#settings113").click();
    await el("#chatActions112").getByText("No muted players.",{exact:true}).waitFor();
    const reads=()=>calls.filter(k=>k==="academy_chat113.lobby").length;
    const beforeOffline=reads();
    await page.evaluate(()=>{
      Object.defineProperty(navigator,"onLine",{configurable:true,value:false});
      window.dispatchEvent(new Event("offline"));
    });
    assert.ok(await el("#send112").isDisabled());
    await page.evaluate(()=>{
      delete navigator.onLine;
      window.dispatchEvent(new Event("online"));
    });
    await Promise.all([
      page.waitForResponse(res=>res.url().endsWith("/rpc/academy_chat113")&&
        res.request().method()==="POST"&&res.request().postDataJSON().op==="lobby"),
      el("#chatActions112 header button").click()
    ]);
    await el("#send112:enabled").waitFor();
    assert.equal(reads(),beforeOffline+1);
    assert.equal(await el("#say96").inputValue(),"Hello gamers");
    assert.ok(!lobby112.length);
    phase="Lobby sends show locally before acknowledgement and preserve a new draft";
    let releasePost;
    holdPost=new Promise(resolve=>{releasePost=resolve;});
    try{
      await el("#send112").click();
      await visible('#feed96 .pending123[data-state="sending"]');
      assert.match(await el("#feed96 .pending123").innerText(),/Hello gamers/);
      assert.equal(await el("#say96").inputValue(),"");
      await el("#say96").fill("Global draft");
      assert.equal(lobby112.length,0);
    }finally{releasePost();holdPost=null;}
    await visible("#feed96 article:not(.pending123) .founder112");
    await el("#feed96 .pending123").waitFor({state:"hidden"});
    assert.equal(await el("#say96").inputValue(),"Global draft");
    assert.equal(lobby112.length,1);
    phase="Global and Spanish chat feeds and drafts";
    const feed113=el("#feed96"), draft113=el("#say96");
    await el("#settings113").click();
    await el("#language113").selectOption("es");
    await visible('#local113[aria-pressed="true"]');
    if(await el("#language113").isVisible())await page.keyboard.press("Escape");
    await feed113.locator("article").waitFor({state:"hidden"});
    assert.equal(await draft113.inputValue(),"","Global draft leaked to Spanish");
    await draft113.fill("Hola compañeros");
    await el("#send112").click();
    await feed113.locator("article:not(.pending123)").getByText("Hola compañeros",{exact:true}).waitFor();
    assert.ok(lobby112.some(row=>row.room==="es"&&row.body==="Hola compañeros"));
    assert.doesNotMatch(await feed113.innerText(),/Hello gamers/);
    await draft113.fill("Borrador en español");
    await el("#global113").click();
    await feed113.getByText("Hello gamers",{exact:true}).waitFor();
    assert.equal(await draft113.inputValue(),"Global draft");
    assert.doesNotMatch(await feed113.innerText(),/Hola compañeros/);
    await el("#local113").click();
    await feed113.getByText("Hola compañeros",{exact:true}).waitFor();
    assert.equal(await draft113.inputValue(),"Borrador en español");
    assert.doesNotMatch(await feed113.innerText(),/Hello gamers/);
    await el("#global113").click();
    await feed113.getByText("Hello gamers",{exact:true}).waitFor();
    await draft113.fill("");
    console.log("Global and Spanish posts, tabs and drafts isolated",width);
    phase="Lobby actions must fit outside the message rail";
    await el("#feed96 .more112").click();
    const remove112=el("#chatActions112").getByRole("button",{name:"Remove message",exact:true});
    await remove112.waitFor();
    assert.ok(await remove112.evaluate(b=>{
      const rect=b.getBoundingClientRect();
      return rect.width>=210 && rect.height<66 && rect.left>=0 && rect.right<=innerWidth &&
        rect.top>=0 && rect.bottom<=innerHeight && b.scrollWidth<=b.clientWidth+1;
    }),"Remove message must be a readable, unobstructed action");
    await remove112.click();
    await el("#chatActions112").getByRole("button",{name:"Remove",exact:true}).click();
    await el("#feed96 article").waitFor({state:"hidden"});
    await el("#managePin112").click();
    await el("#chatActions112 textarea").fill("New puzzle today");
    await el("#chatActions112").getByRole("button",{name:"Pin announcement",exact:true}).click();
    await visible("#pin112 p");
    assert.equal(await el("#pin112 p").textContent(),"New puzzle today");
    if(mobile)await el("#hideLobby96").click();
    console.log("Lobby posting, menu layout, removal and pin passed",width);

    phase="Player alerts shows the site total independently of private names";
    await el("#activityBell").click();
    await visible("#activityPanel #onlineList p");
    const onlineLabel=async text=>el("#presence81").filter({hasText:text}).waitFor({state:"visible"});
    await onlineLabel(/^7 online$/);
    assert.match(await el("#activityBell").getAttribute("aria-label"),/7 online/);
    assert.match(await el("#onlineList").innerText(),/No one is sharing/);
    assert.equal(await el("#onlineList button").count(),0);
    assert.ok(await el("#activityPanel").evaluate(panel=>panel.scrollWidth<=panel.clientWidth+1));
    onlineTotal=1;
    await el("#refreshActivity").click();
    await onlineLabel(/^1 online$/);
    assert.equal(await el("#royalOnline").textContent(),"1");
    onlineTotal=null;
    await reconnect();
    await onlineLabel(/^Count unavailable$/);
    onlineTotal=7;
    await reconnect();
    await onlineLabel(/^7 online$/);
    await el("#closeActivity").click();
    console.log("Player alerts total, privacy, refresh and recovery passed",width);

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
    phase="YouTube competition and owner library";
    await go("?go=sprint");
    await visible("#yt106[open] .yt-row");
    phase="YouTube reload with expired access and fresh tab storage";
    await page.evaluate(()=>{
      const key="gm-device-session108",auth=JSON.parse(localStorage.getItem(key));
      auth.expires_at=1;
      localStorage.setItem(key,JSON.stringify(auth));
      sessionStorage.clear();
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await visible("#yt106[open] .yt-row");
    assert.equal(new URL(page.url()).search,"?go=sprint");
    assert.equal(await el("#yt-title106").textContent(),"Daily Sprint");
    assert.equal(await page.evaluate(()=>window.academyLocalProfile),user.id);
    await sync();
    const ytButton=name=>el("#yt106").getByRole("button",{name});
    assert.equal(await ytButton(/Pick a puzzle/).count(),0);
    await ytButton(/Start · 30s/).click();
    await visible("#yt106 .yt-time");
    const sameBoard=async(expectedFile='h')=>{
      await visible("#yt106 .board .sq .piece-custom");
      const styles=await page.evaluate(()=>{
        const board=document.querySelector("#yt106 .board");
        const colors=root=>["light","dark"].map(shade=>getComputedStyle(root.querySelector(".sq."+shade)).backgroundColor);
        return {actual:colors(board),expected:["--light","--dark"].map(key=>{
          const probe=document.createElement("span");
          probe.style.backgroundColor="var("+key+")";
          document.body.append(probe);
          const value=getComputedStyle(probe).backgroundColor;
          probe.remove();
          return value;
        }),label:board.querySelector(".sq .coord")?.dataset.letter,
          set:board.querySelector(".piece-custom")?.dataset.vector,preference:document.body.dataset.pieceStyle};
      });
      assert.deepEqual(styles.actual,styles.expected);
      assert.equal(styles.label,expectedFile);
      assert.equal(styles.set.replace(/\d+$/,""),styles.preference);
    };
    await sameBoard();
    for(const sq of ["d5","g2"])await el('#yt106 [data-square="'+sq+'"]').click();
    await ytButton("Standings").waitFor({state:"visible"});
    await sameBoard();
    await ytButton("Standings").click();
    await visible("#yt106 .yt-me");
    assert.match(await el("#yt106 .yt-me").innerText(),/3\.800s/);
    // Verify the generated preview, without sending or downloading anything.
    await ytButton("Share score").click();
    const preview=page.locator("#art117[open]");
    await preview.locator("#saveArt117[download]").waitFor();
    await page.waitForFunction(()=>document.querySelector("#art117[open] img")?.naturalWidth>0);
    assert.deepEqual(await preview.locator("img").evaluate(i=>[i.naturalWidth,i.naturalHeight]),[1080,1350]);
    await preview.locator("#closeArt117").click();
    await preview.waitFor({state:"hidden"});

    yt.owner=true;
    yt.cards=[];
    await ytButton("Refresh").click();
    await ytButton(/Pick a puzzle/).click();
    await el("#yt106 input").fill("0000H");
    await ytButton("Next move").click();
    await sameBoard();
    assert.equal(await el("#yt106 .yt-tile").count(),64);
    assert.ok(await el("#yt106").evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    page.once("dialog",d=>d.accept());
    await ytButton("Publish puzzle 1").click();
    await visible("#yt106 .yt-row");
    await ytButton("Close Daily Sprint").click();
    await visible("#youtubeHome108 .ytFeed108 button[data-state=preview]");
    assert.match(await el("#youtubeHome108").innerText(),/Published/);
    phase="YouTube owner random picks";
    const picks114=()=>el("#yt106 .yt-pick114").evaluateAll(nodes=>nodes.map(n=>n.dataset.id));
    const reopen114=async()=>{
      await el("#youtubeHome108 [data-youtube106]").click();
      await visible("#yt106 [data-publish114='2']");
    };
    assert.equal(yt.cards[0].id,"0000H");
    await reopen114();
    const partial=await picks114();
    assert.equal(partial.length,2);
    assert.ok(!partial.includes("0000H"));
    assert.equal(await el("#yt106 [data-publish114='1']").count(),0);
    await ytButton("Close Daily Sprint").click();
    await reopen114();
    assert.ok((await picks114()).every(id=>!partial.includes(id)));
    assert.equal(yt.cards.length,1);
    await ytButton("Close Daily Sprint").click();
    yt.cards=[];
    await reopen114();
    const initial=await picks114();
    assert.equal(new Set(initial).size,3);
    await ytButton("Shuffle picks").click();
    const next=await picks114();
    assert.ok(next.every(id=>!initial.includes(id)));
    assert.equal(yt.cards.length,0);
    await el("#yt106 .yt-look114").first().click();
    const previewFen=require("../assets/problems.json").find(p=>p[0]===next[0])[1];
    await sameBoard(previewFen.split(" ")[1]==="w"?"a":"h");
    await ytButton("Back to picks").click();
    assert.deepEqual(await picks114(),next);
    for(let slot=1;slot<=3;slot++){
      await ytButton("Publish puzzle "+slot).click();
      await el("#yt106 [data-publish114='"+slot+"']").waitFor({state:"detached"});
      assert.deepEqual(yt.cards.map(c=>c.id),next.slice(0,slot));
      assert.deepEqual(await picks114(),next.slice(slot));
    }
    assert.equal(await el("#yt106 .yt-row").count(),3);
    assert.equal(await el("#yt106 [data-publish114]").count(),0);
    await ytButton("Close Daily Sprint").click();
    console.log("Random publisher suggestions, preview, partial day and three posts passed",width);
    await mounted("home");
    await sync();
    phase="member coach memory and weekly report";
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
    await el("#pv84").evaluate(n=>n.closest("details").open=true);
    await el("#pv84").selectOption("10");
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
    assert.equal(meta?.pv,"10","Ten Stockfish lines must survive account sync");
    assert.equal(meta?.goal,"3");
    assert.equal(meta?.dna97?.goal,2000,"Training goal not present in the acknowledged save");
    await go("?go=settings");
    await mounted("settings");
    assert.equal(await el("#layout84").inputValue(),"Advanced");
    assert.equal(await el("#goal84").inputValue(),"3");
    assert.equal(await el("#reviewLines123").inputValue(),"10");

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
    const puzzleActivity=usageResponse("puzzles");
    await square("e8").click();await square("e7").click();
    await puzzleActivity;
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
    phase="persisted rewards after navigation";
    await growth.recheck(page);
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
      phase="admin overview, tools, inbox and keyboard navigation";
      await admin116.check(page);
      phase="admin dashboard and return to beta queue";
      await growth.admin(page);
      phase="verified beta applicant and administrator";
      const counter=el("#betaAdmin100 .betaCount100");
      assert.match(await counter.innerText(),/1 spot left/);
      assert.match(await counter.innerText(),/9 of 10 approved/);
      assert.equal(await counter.locator("progress").getAttribute("value"),"9");
      await fits("Admin beta queue");
      page.once("dialog",d=>d.accept());
      await el("#betaAdmin100 [data-op=accept]").click();
      await el("#betaAdmin100").filter({hasText:"All spots filled"}).waitFor({state:"visible"});
      assert.ok(await el("#pending116").isHidden());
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
    assert.equal(await page.evaluate(()=>localStorage.getItem("gm-device-session108")),null);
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
