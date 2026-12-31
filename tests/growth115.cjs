// Per-context fixtures used only by the intercepted member98 browser suite.
const assert=require("node:assert/strict");

module.exports=function growth115(handle,isAdmin){
  const rewards={handle,day:"2026-12-21",days:1,streak:1,best:1,todayXP:5,bonus:5,title:"",frame:"",
    items:[
      {id:"arrival",kind:"title",group:"login",name:"First Light",label:"Days signed in",value:1,goal:1,unlocked:true},
      {id:"steadfast",kind:"title",group:"login",name:"Steadfast",label:"Consecutive days",value:1,goal:7,unlocked:false},
      {id:"dusk",kind:"frame",group:"play",name:"Dusk",label:"Games played",value:2,goal:1,unlocked:true},
      {id:"past",kind:"title",group:"youtube",name:"Old Medal",label:"Completed challenges",value:2,goal:1,unlocked:true},
      {id:"future",kind:"title",group:"youtube",name:"Closed Medal",label:"Completed challenges",value:2,goal:5,unlocked:false},
      {id:"scout",kind:"title",group:"referral",name:"Talent Scout",label:"Qualified invites",value:1,goal:1,unlocked:true}
    ]};
  const invitation={code:"AABBCCDDEEFF",pending:2,qualified:1,claimed:false,canClaim:true};
  let checkins=0;
  const rpc={
    academy_rewards115({op,payload}){
      if(op==="show")return {handle:payload.handle,title:"",frame:""};
      if(op==="checkin")checkins++;
      else if(op==="style"){
        assert.deepEqual(payload,{color:24,font:5});
        rewards.style=payload;
      }else if(op==="showcase"){
        assert.ok(payload.ids.length<=3);
        rewards.pins=payload.ids.map(id=>rewards.items.find(x=>x.id===id&&x.unlocked));
        assert.ok(rewards.pins.every(Boolean));
      }
      else{
        assert.equal(op,"equip");
        const {kind,id}=payload;
        assert.ok(["title","frame"].includes(kind));
        assert.ok(!id||rewards.items.some(i=>i.kind===kind&&i.id===id&&i.unlocked));
        rewards[kind]=id;
      }
      return rewards;
    },
    academy_referral115({op,payload}){
      if(op==="claim"){
        assert.equal(payload.code,"102030405060");
        invitation.claimed=true;
        invitation.canClaim=false;
      }else assert.equal(op,"status");
      return invitation;
    },
    academy_weekly115(){
      return {monday:"2026-12-21",day:1,bests:{1:9},current:[
        {place:1,handle:"StoneCastle",days:1,points:14},
        {place:2,handle,mine:true,days:1,points:9}
      ],previous:[
        {place:1,handle:"SilverBishop",days:5,points:83},
        {place:1,handle:"BlackKnight",days:7,points:83}
      ]};
    },
    academy_beta_dashboard115({view_key,search_term,page_number}){
      assert.ok(isAdmin,"Only an administrator can request beta data");
      assert.ok(["all","pending"].includes(view_key));
      assert.equal(search_term,"");
      assert.equal(page_number,1);
      const pending={handle:"NewKnight",status:"pending",device:"iPhone",level:"Beginner",
        registered:"2026-12-20T12:00:00Z",applied:"2026-12-21T12:00:00Z"};
      const items=view_key==="pending"?[pending]:[pending,
        {handle:"QuickRook",status:"accepted",stage:"review",puzzles:5,reviewed:true,game:true,
          submitted:"2026-12-21T10:00:00Z",feedback:"More <strong>puzzles</strong> please."}];
      return {state:"open",accepted:9,capacity:10,openedAt:"2026-12-15T12:00:00Z",
        counts:{registered:12,applied:10,pending:1,enrolled:9,completed:3,feedback:3,review:1,
          ready:0,sending:0,paid:2,paidCents:1000},items,matched:items.length,size:25,page:1};
    },
    academy_health123({op,payload}){
      if(op==="batch"){
        for(const row of payload.rows)assert.deepEqual(Object.keys(row).sort(),["area","count","metric","ms","peak"]);
        return true;
      }
      assert.ok(isAdmin);
      assert.equal(op,"report");
      return {at:new Date().toISOString(),rows:[
        {area:"play",metric:"rpc",count:20,recent:2,peak:1234,avg:130},
        {area:"play",metric:"slow",count:1,recent:1,peak:1234,avg:1234},
        {area:"learn",metric:"error",count:2,recent:0,peak:0,avg:0}
      ]};
    },
    academy_retention125({op,payload}){
      if(op==="track"){
        assert.deepEqual(Object.keys(payload),["feature"],"Usage events should include only the feature");
        assert.match(payload.feature,/^[a-z]+$/);
        return {open:!isAdmin};
      }
      assert.ok(isAdmin,"Only an administrator can request usage reports");
      assert.equal(op,"report");
      assert.ok([1,7,30,90].includes(payload.days));
      assert.ok(["all","organic","beta","applicants"].includes(payload.group));
      const wide=payload.days===90, base={from:payload.days===7?"2026-12-15":"2026-09-23",
        to:"2026-12-21",sessionFrom:"2026-12-19",active:0,returning:0,today:0,new:0,started:0,back:0,
        eligible1:0,back1:0,eligible7:0,back7:0,eligible30:0,back30:0,
        session:{home:0,browsed:0,started:0,completed:0,ongoing:0},features:[],returnFeatures:[],exits:[]};
      if(payload.group==="applicants")return base;
      if(payload.group!=="all")return {...base,active:payload.group==="organic"?6:2,returning:1,
        today:1,returnFeatures:[{code:payload.group==="organic"?"rush":"youtube",players:1}]};
      return {...base,active:payload.days===7?8:16,returning:5,today:3,new:6,started:4,back:2,
        eligible1:4,back1:2,eligible7:wide?3:0,back7:wide?2:0,eligible30:wide?2:0,back30:0,
        session:{home:1,browsed:1,started:1,completed:2,ongoing:1},
        exits:[{code:"training",stage:1,players:1},{code:"puzzles",stage:2,players:1}],
        features:[{code:"puzzles",players:4},{code:"weekly",players:2},{code:"chat",players:1}],
        returnFeatures:[{code:"puzzles",players:3},{code:"weekly",players:2}]};
    }
  };

  async function fits(dialog){
    assert.ok(await dialog.evaluate(d=>{
      const rect=d.getBoundingClientRect();
      return rect.left>=-1 && rect.right<=innerWidth+1 && rect.top>=-1 && rect.bottom<=innerHeight+1 &&
        d.scrollWidth<=d.clientWidth+1;
    }),"Dashboard dialog should fit the viewport without horizontal scrolling");
  }
  async function xp(page){
    const values=await page.evaluate(()=>{
      const study=JSON.parse(localStorage.getItem("gm-study")||"{}");
      return {score:window.academyScore().xp,training:Object.keys(study.wins||{}).length*10+(study.bonus||0)};
    });
    assert.equal(values.score,values.training+5,"Daily XP should count once and stay out of saved training XP");
  }
  async function player(page){
    const dialog=page.locator("#growth115");
    const action=name=>dialog.getByRole("button",{name,exact:true});
    if(await page.locator("#clubTools351").isHidden())await page.locator("#clubToggle351").click();
    await page.locator("#ways115 [data-open115=rewards]").click();
    await dialog.locator(".earned115").filter({hasText:"+5 XP today"}).waitFor();
    await xp(page);
    await fits(dialog);
    assert.equal(await dialog.locator(".done115").count(),1);
    assert.equal(await action("Equip Steadfast").count(),0);
    await action("Legacy").click();
    assert.ok(await action("Equip Old Medal").isVisible());
    assert.doesNotMatch(await dialog.innerText(),/Daily Sprint|Closed Medal/);
    await action("Sign-in").click();
    await action("Equip First Light").click();
    await action("Remove First Light").waitFor();
    await require("./titles123.cjs")(page);
    for(const id of ["myTitle86","title82","lobbyTitle86"]){
      assert.equal(await page.locator("#"+id).getAttribute("data-title-color123"),"24");
    }
    const showcase=dialog.locator(".showcase123");
    await showcase.locator("summary").click();
    assert.equal(await showcase.locator("[data-pin=steadfast]").count(),0);
    for(const pin of ["scout","arrival","dusk"])await showcase.locator("[data-pin="+pin+"]").click();
    await action("Save showcase").click();
    await showcase.getByText("Showcase saved.").waitFor();
    assert.deepEqual(await showcase.locator(".pins123 b").allTextContents(),["Talent Scout","First Light","Dusk"]);
    await fits(dialog);
    await showcase.locator("summary").click();
    await action("Play").click();
    await action("Equip Dusk").click();
    await action("Remove Dusk").waitFor();
    assert.equal(await page.locator("#me78 .avatar78").getAttribute("data-frame115"),"dusk");
    await dialog.locator("[data-tab=referrals]").click();
    const link=dialog.getByLabel("Personal invitation link");
    await link.waitFor();
    const expected=new URL("./",page.url());
    expected.searchParams.set("join","1");
    expected.searchParams.set("ref",invitation.code);
    assert.equal(await link.inputValue(),expected.href);
    assert.equal(await dialog.locator(".refCode115 code").textContent(),invitation.code);
    assert.match(await dialog.locator(".refStep115.earned").innerText(),/Talent Scout/);
    await dialog.locator(".refManual115 summary").click();
    await dialog.locator("#applyReferral115").fill("1020-3040-5060");
    await action("Apply code").click();
    await dialog.locator(".refLinked115").waitFor();
    await fits(dialog);
    await dialog.locator("[data-tab=weekly]").click();
    await dialog.locator(".cupMine115").waitFor();
    assert.match(await dialog.locator(".cupHeading115").innerText(),/Rank #2 · 9 points/);
    assert.equal(await dialog.locator(".cupMine115 td").last().textContent(),"9");
    assert.equal(await dialog.locator(".cupStrip115 [aria-current=date] strong").textContent(),"9");
    await action("Last week").click();
    assert.equal(await dialog.locator(".cupFirst115").count(),2);
    assert.match(await dialog.locator(".cupWinners115").innerText(),/SilverBishop, BlackKnight/);
    await fits(dialog);
    const before=checkins;
    await dialog.locator("[data-tab=rewards]").click();
    await action("Remove First Light").waitFor();
    assert.equal(await dialog.locator(".showcase123 .pins123 b").count(),3);
    assert.equal(await dialog.locator(".summaryTitle123").getAttribute("data-title-color123"),"24");
    assert.ok(checkins>before,"Returning to Rewards should refresh the signed-in player");
    await xp(page);
    await action("Close player rewards").click();
    await dialog.waitFor({state:"hidden"});
    console.log("Daily XP, titles, frames, invitations and tied Cup winners passed",page.viewportSize().width);
  }
  async function recheck(page){
    await page.locator("#portrait82[data-frame115=dusk]").waitFor({state:"attached"});
    assert.equal(await page.locator("#nickname82 + #myTitle86 ~ .wear115").textContent(),"First Light");
    await xp(page);
  }
  async function admin(page){
    const dialog=page.locator("#admin115");
    await page.locator("#adminButtons115 [data-open115=beta]").click();
    await dialog.locator(".betaRows summary").first().waitFor();
    assert.match(await dialog.locator(".betaSeats").innerText(),/9 of 10 spots filled/);
    assert.match(await dialog.locator(".betaSeats").innerText(),/\$10 paid/);
    const reviewed=dialog.locator(".betaRows details").filter({hasText:"QuickRook"});
    await reviewed.locator("summary").click();
    assert.match(await reviewed.locator(".betaQuote").innerText(),/<strong>puzzles<\/strong>/);
    assert.equal(await reviewed.locator(".betaDone").count(),4);
    await fits(dialog);
    await dialog.getByLabel("Filter beta records").selectOption("pending");
    await reviewed.waitFor({state:"detached"});
    assert.equal(await dialog.locator(".betaRows bdi").textContent(),"NewKnight");
    await dialog.locator("[data-tab=analytics]").click();
    const active=dialog.locator(".metric115 strong").first();
    await active.waitFor();
    assert.equal(await active.textContent(),"16");
    await dialog.locator(".health123 summary").click();
    await dialog.locator(".health123 .signals123").waitFor();
    assert.deepEqual(await dialog.locator(".healthGrid123 strong").allTextContents(),["2","1","130 ms","1234 ms"]);
    await fits(dialog);
    await dialog.locator(".health123 summary").click();
    const retention=dialog.locator(".usageRetention115"), audience=dialog.getByLabel("Player group");
    assert.deepEqual(await retention.locator("strong").allTextContents(),["50%","67%","0%"]);
    assert.match(await dialog.locator(".usageGrid115").first().innerText(),/2\s+40%/);
    const onReturn=dialog.locator(".usageGrid115").first().locator(".usageCard115").last();
    assert.doesNotMatch(await onReturn.innerText(),/Chat sends/);
    await dialog.getByText("Where players stopped",{exact:true}).click();
    await dialog.getByText("Learning menu",{exact:true}).waitFor();
    await fits(dialog);
    await dialog.getByLabel("Date range").selectOption("7");
    await active.filter({hasText:"8"}).waitFor();
    assert.match(await dialog.locator(".usageRetention115").innerText(),/50%/);
    assert.match(await onReturn.innerText(),/Weekly events/);
    assert.deepEqual(await retention.locator("strong").allTextContents(),["50%","—","—"]);
    await audience.selectOption("beta");
    await active.filter({hasText:"2"}).waitFor();
    assert.match(await onReturn.innerText(),/Daily Sprint/);
    await audience.selectOption("organic");
    await active.filter({hasText:"6"}).waitFor();
    assert.match(await onReturn.innerText(),/Puzzle Rush/);
    await audience.selectOption("applicants");
    await dialog.locator(".usageEmpty115").waitFor();
    assert.deepEqual(await retention.locator("strong").allTextContents(),["—","—","—"]);
    await fits(dialog);
    await dialog.locator("[data-tab=beta]").click();
    await dialog.locator(".betaRows summary").first().waitFor();
    await dialog.getByRole("button",{name:"Review applications & payouts"}).click();
    await dialog.waitFor({state:"hidden"});
    await page.locator("#betaAdmin100 [data-op=accept]").waitFor();
    assert.equal(await page.evaluate(()=>document.activeElement?.id),"betaAdmin100");
    console.log("Admin beta, usage reports and return to manual controls passed",page.viewportSize().width);
  }
  return {rpc,player,recheck,admin};
};
