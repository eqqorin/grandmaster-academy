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
    await Promise.all([
      page.waitForResponse(r=>r.url().endsWith("/rpc/academy_admin_summary")&&r.request().method()==="POST"),
      panel.locator("#adminRefresh").click()
    ]);
    await stats.filter({hasText:"37"}).waitFor();
    await selected("overview");
    await panel.locator("#overview116 [data-open115=analytics]").click();
    await page.locator("#admin115 .metric115 strong").first().waitFor();
    await page.locator("#admin115 .close115").click();
    await panel.locator("#overview116 [data-youtube106]").click();
    await page.locator("#yt106[open] .yt-row").first().waitFor();
    await page.locator("#yt106 header button").click();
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
    await expand(panel.locator("#flags116").filter({hasText:"No flagged solves"}));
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
  return {check,contact};
};
