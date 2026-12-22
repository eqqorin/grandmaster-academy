// Runs only inside the local member98 fixture. Contact and channel reads are
// intercepted there, and resolving a report changes only this closure.
const assert=require("node:assert/strict");

module.exports=function admin116(){
  const id="ab118bd9-8005-4f74-bffc-498ab1f416c7";
  const draft="Thanks for reporting this. We fixed the layout.";
  const issue="iPhone board <b>layout</b> "+("x".repeat(180));
  let reverse=false,incomplete=false,resolved=0;

  function contact(body){
    if(body.task==="resolve"){
      assert.equal(body.id,id);
      assert.equal(body.body,draft);
      assert.equal(++resolved,1);
      return {ok:true};
    }
    assert.equal(body.task,"inbox");
    if(incomplete)return {};
    const items=[{id:"deffe7ad-ebe1-462a-a3c4-e4363d286162",topic:"suggestion",
      body:"More rook endings, please.",created:"2026-12-21T14:00:00Z"}];
    if(!resolved)items.unshift({id,topic:"bug",body:issue,created:"2026-12-21T15:00:00Z"});
    // Reorder tickets on refresh to make sure replies follow their ticket ID.
    if(reverse)items.reverse();
    return {items};
  }

  const moves=("d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 h7h6 g5h4 b7b6 c4d5 f6d5 "+
    "h4e7 d8e7 c3d5 e6d5 a1c1 c8e6 d1a4 c7c5 a4a3 f8c8 f1b5 a7a6 d4c5 b6c5 e1g1 a8a7").split(" ");
  let reviewed=false,scan=null;
  function fair({op,payload}){
    if(op==="dashboard"){
      assert.ok(["all","pending","reviewed","unscanned"].includes(payload.filter));
      const unscanned=!scan&&!reviewed;
      const seat={reports:0,samples:9,mean:4020,spread:1300,regularGames:0,games:0};
      const g={id,white:"WhiteRook",black:"BlackKnight",flags:["blackReport"],result:"1-0",reason:"Resignation",
        stamp:"2026-12-22T06:00:00Z",plies:moves.length,seconds:300,inc:0,reviewed,pending:!reviewed,unscanned,
        w:{...seat,scan:scan?.white},b:{...seat,scan:scan?.black,reports:1,reported:true}};
      const games=payload.filter==="all"||g[payload.filter]?[g]:[];
      return {total:1,pending:Number(!reviewed),unscanned:Number(unscanned),reviewed:Number(reviewed),count:games.length,
        games,puzzleCount:1,puzzles:[{handle:"Sample",kind:"rush",attempts:4,days:3,mean:520,latest:"2026-12-21"}]};
    }
    assert.equal(payload.id,id);
    if(op==="game")return {moves};
    if(op==="scan"){
      assert.equal(payload.depth,9);
      for(const side of ["white","black"]){
        assert.deepEqual(Object.keys(payload[side]).sort(),["checked","critical","criticalMatched","matched"]);
        assert.ok(payload[side].checked<=6);
      }
      scan=payload;
    }else{assert.equal(op,"review");reviewed=true;}
    return {ok:true};
  }
  async function check(page){
    const panel=page.locator("#adminPanel");
    const tab=name=>panel.locator("[data-tab116="+name+"]");
    const selected=async name=>{
      await panel.locator('[data-tab116="'+name+'"][aria-selected=true]').waitFor();
      assert.equal(await panel.locator("[data-tab116][aria-selected=true]").count(),1);
    };
    const fits=async name=>{
      const dims=await panel.evaluate(p=>({
        left:p.getBoundingClientRect().left,
        right:p.getBoundingClientRect().right,
        viewport:innerWidth,
        beyond:Math.max(document.documentElement.scrollWidth-innerWidth,p.scrollWidth-p.clientWidth)
      }));
      assert.ok(dims.left>=-1&&dims.right<=dims.viewport+1&&dims.beyond<=2,
        name+" overflows "+JSON.stringify(dims));
    };
    const expand=async item=>{
      const closed=item.locator("xpath=ancestor::details[not(@open)]").first();
      if(await closed.count())await closed.locator(":scope > summary").click();
      await item.waitFor();
    };

    await selected("overview");
    const stats=panel.locator("#overview116 #adminStats");
    await stats.waitFor();
    assert.match(await stats.innerText(),/online/i);
    assert.match(await stats.innerText(),/live games/i);
    assert.deepEqual(await stats.locator(".adminMetric strong").allTextContents(),["37","34","4","0"]);
    await panel.locator("#pending116").filter({hasText:"1"}).waitFor();
    assert.match(await panel.locator("#betaHint116").innerText(),/9\/10/);
    assert.equal(await panel.locator("#breakdown116 .flag80").count(),3);
    assert.ok(await panel.locator("#betaAdmin100").isHidden());
    await fits("Overview");
    const monitor=panel.locator("#server130");
    const summary=monitor.locator("summary");
    assert.equal(await monitor.locator("strong").count(),0);
    await summary.click();
    await monitor.getByText("12 / 60",{exact:true}).waitFor();
    assert.match(await monitor.innerText(),/3 queued · 1 stalled/);
    assert.match(await monitor.innerText(),/Manual scan needed/);
    assert.equal(await monitor.locator("svg rect").count(),3);
    await fits("Server performance");
    await Promise.all([page.waitForResponse(r=>r.url().endsWith("/rpc/academy_server130")&&r.request().method()==="POST"),
      panel.locator("#serverRefresh130").click()]);
    await summary.click();
    await monitor.locator("strong").first().waitFor({state:"detached"});
    await Promise.all([
      page.waitForResponse(r=>r.url().endsWith("/rpc/academy_admin_summary")&&r.request().method()==="POST"),
      panel.locator("#adminRefresh").click()
    ]);
    await stats.filter({hasText:"37"}).waitFor();
    await selected("overview");
    await panel.locator("#openFair126").click();
    const fairPanel=page.locator("#fair126[open]");
    const card=fairPanel.locator(".game126:not(.puzzle126)");
    const action=name=>fairPanel.getByRole("button",{name,exact:true});
    await fairPanel.locator(".puzzle126 summary").click();
    assert.match(await fairPanel.innerText(),/Ranked Rush/);
    await card.locator("summary").click();
    assert.match(await card.innerText(),/Reported in this game/);
    await action("Replay game").click();
    await fairPanel.locator(".fairBoard126 .sq").first().waitFor();
    assert.equal(await fairPanel.locator(".fairBoard126 .sq").count(),64);
    await action("Previous").click();
    assert.match(await fairPanel.innerText(),/Ply 31 of 32/);
    assert.ok(await fairPanel.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    await action("Compare moves").click();
    await fairPanel.getByText("1 game scanned.",{exact:true}).waitFor({timeout:30000});
    assert.ok(scan);
    assert.ok(await action("Recheck on this device").isVisible());
    await action("Mark reviewed").click();
    await fairPanel.getByText("Marked reviewed. No penalty applied.",{exact:true}).waitFor();
    await fairPanel.getByLabel("Filter rated games").selectOption("pending");
    await fairPanel.locator(".empty126").waitFor();
    await action("Close fair play").click();
    await fairPanel.waitFor({state:"hidden"});
    console.log("Fair play review, Stockfish scan, replay and filters passed",page.viewportSize().width);
    await panel.locator("#overview116 [data-open115=analytics]").click();
    await page.locator("#admin115 .metric115 strong").first().waitFor();
    await page.locator("#admin115 .close115").click();
    assert.equal(await panel.locator("[data-youtube106]").count(),0);
    assert.equal(await panel.locator("#sprint116, #flags116").count(),0);
    await selected("overview");

    await tab("overview").focus();
    await page.keyboard.press("ArrowRight");
    await selected("beta");
    assert.ok(await tab("beta").evaluate(n=>n===document.activeElement));
    await panel.locator("#betaAdmin100 [data-op=accept]").waitFor();
    await fits("Beta");
    await page.keyboard.press("ArrowRight");
    await selected("inbox");
    const tickets=panel.locator("#inbox116 #ticketInbox details.ticket116");
    const bug=tickets.filter({hasText:/Bug report/i});
    const suggestion=tickets.filter({hasText:/Suggestion/i});
    await bug.locator("summary").waitFor();
    assert.equal(await tickets.count(),2);
    assert.ok(await bug.locator("textarea").isHidden());
    await fits("Closed tickets");
    const search=panel.locator("#searchTickets116");
    for(const term of [id.slice(0,8),"bug","iphone"]){
      await search.fill(term);
      await bug.locator("summary").waitFor();
      await suggestion.waitFor({state:"hidden"});
    }
    await search.fill("");
    await suggestion.locator("summary").waitFor();
    await bug.locator("summary").click();
    const answer=bug.locator("textarea");
    await answer.fill(draft);
    assert.ok((await bug.innerText()).includes(issue));
    await fits("Expanded ticket");

    await tab("tools").click();
    await selected("tools");
    assert.ok(await answer.isHidden());
    await expand(panel.locator("#moderation68"));
    const metrics=panel.locator("#pickMetrics");
    if(!(await metrics.evaluate(m=>m.open)))await metrics.locator("summary").click();
    await metrics.locator("#metric67").filter({hasText:"15 voters"}).waitFor();
    assert.doesNotMatch(await panel.innerText(),/Archived Sprint reviews|No flagged solves/i);
    const message=panel.locator("#discord-message");
    await expand(message);
    await panel.locator("#discord-channel option[value=announcements]").waitFor({state:"attached"});
    await message.fill("Private test draft");
    await fits("Tools");

    await tab("inbox").click();
    await selected("inbox");
    await bug.locator("summary").waitFor();
    incomplete=true;
    await panel.locator("#refreshInbox").click();
    await panel.locator("#ticketNotice116").filter({hasText:"unavailable"}).waitFor();
    assert.equal(await answer.inputValue(),draft,"An incomplete refresh must not discard a reply");
    incomplete=false;
    reverse=true;
    await panel.locator("#refreshInbox").click();
    await tickets.first().filter({hasText:/Suggestion/i}).waitFor();
    assert.ok(await bug.evaluate(n=>n.open),"Refresh should leave the current conversation expanded");
    assert.equal(await answer.inputValue(),draft);
    assert.equal(await suggestion.locator("textarea").inputValue(),"");
    assert.equal(resolved,0);
    await bug.getByRole("button",{name:/resolve/i}).click();
    await bug.waitFor({state:"detached"});
    assert.equal(resolved,1);
    await suggestion.locator("summary").waitFor();
    await tab("tools").click();
    await expand(message);
    assert.equal(await message.inputValue(),"Private test draft");
    await tab("overview").click();
    await selected("overview");
    await panel.locator("#goBeta116").click();
    await selected("beta");
    await panel.locator("#betaAdmin100 [data-op=accept]").waitFor();
    console.log("Admin navigation, overview, support drafts and tools passed",page.viewportSize().width);
  }
  return {check,contact,fair};
};
