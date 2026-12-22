// Only used by the intercepted member98 browser suite. No sessions, challenges
// or signups leave this fixture. Roles here represent two separate server views.
const assert=require("node:assert/strict");

module.exports=function club117(handle,admin){
  const rivals=[
    {handle:"Eqqo",played:6,wins:3,draws:1},
    {handle:"LongNameTestPlayer17",played:4,wins:1,draws:1},
    {handle:"RookCheck",played:3,wins:2,draws:0},
    {handle:"NewKnight",played:0,wins:0,draws:0}
  ];
  const id="d444f07b-af22-4816-aa29-100beeeae861";
  let mine=12,target=15,host=false,event=null,expectedStart,expired=true;
  const writes=[];
  function rpc({op,payload}){
    if(op==="home"){
      assert.deepEqual(payload,{});
      return admin?{admin:true,host:false,event:null,pending:0,tickets:0}:{event:null,apply:false};
    }
    if(op==="scores"){
      assert.deepEqual(payload,{});
      return {date:"2026-12-21",name:handle,founder:"Eqqo",host,mine,target,friends:rivals};
    }
    if(op==="session")assert.deepEqual(payload,{});
    else{
      writes.push(op);
      if(op==="schedule"){
        assert.ok(host&&!event);
        assert.deepEqual(payload,{starts:expectedStart,minutes:30});
        event={id,starts:expectedStart,ends:new Date(Date.parse(expectedStart)+1800000).toISOString(),
          joined:false,live:false};
      }else{
        assert.deepEqual(payload,{event:id});
        assert.ok(event);
        if(op==="cancel"){
          assert.ok(host);
          event=null;
        }else{
          assert.ok(!host);
          assert.equal(op,event.joined?"leave":"join");
          if(expired){expired=false;return {error:"expired"}}
          event.joined=op==="join";
        }
      }
    }
    return {host,founder:"Eqqo",event:event&&host?{...event,players:["GuestKnight"]}:event};
  }

  async function check(page){
    const dialog=page.locator("#club117");
    const tab=name=>dialog.locator("[data-target="+name+"]");
    const button=name=>dialog.getByRole("button",{name,exact:true});
    const open=()=>page.locator("#ways115 [data-club117=daily]").click();
    const fits=async label=>{
      const dims=await dialog.evaluate(d=>[d.clientWidth,d.scrollWidth,innerWidth]);
      assert.ok(dims[1]<=dims[0]+1&&dims[0]<=dims[2],label+" overflowed "+dims);
    };
    await open();
    await dialog.locator(".scores117").waitFor();
    assert.deepEqual(await dialog.locator(".scores117 strong").allTextContents(),["12","15"]);
    assert.match(await dialog.locator(".gold117 h3").innerText(),/4 more/);
    await button("Play 3-minute Rush").waitFor();
    await fits("Daily score");
    mine=target;
    await button("Refresh").click();
    await dialog.locator(".gold117 h3").filter({hasText:/tied/}).waitFor();
    mine=18;
    await button("Refresh").click();
    await dialog.locator(".gold117 h3").filter({hasText:/ahead by 3/}).waitFor();
    // Verify the generated preview, without sending or downloading anything.
    await button("Share score").click();
    const preview=page.locator("#art117[open]");
    await preview.locator("#saveArt117[download]").waitFor();
    await page.waitForFunction(()=>document.querySelector("#art117[open] img")?.naturalWidth>0);
    assert.deepEqual(await preview.locator("img").evaluate(i=>[i.naturalWidth,i.naturalHeight]),[1080,1350]);
    await preview.locator("#closeArt117").click();
    await preview.waitFor({state:"hidden"});

    await tab("friends").click();
    const rows=dialog.locator(".rivals117 > div");
    await button("Challenge Eqqo").waitFor();
    assert.equal(await rows.count(),5);
    assert.deepEqual(await rows.nth(1).locator("b").allTextContents(),["3","1","2","2.5"]);
    assert.match(await rows.nth(1).innerText(),/#1\s+Eqqo/);
    assert.match(await rows.nth(2).innerText(),/#1\s+LongNameTestPlayer17/);
    assert.match(await rows.nth(3).innerText(),/#3\s+RookCheck/);
    assert.doesNotMatch(await rows.nth(4).innerText(),/#\d/);
    await fits("Friend leaderboard");
    await button("Challenge Eqqo").click();
    await page.locator("#challengeTitle112").filter({hasText:"Challenge Eqqo"}).waitFor();
    await page.locator("#challenge112 [aria-label='Close challenge']").click();
    await page.locator("#challenge112").waitFor({state:"detached"});

    // First the host schedules a session, then a second player sees it.
    await open();
    host=true;
    await tab("session").click();
    const start=dialog.locator(".schedule117 input[type=datetime-local]");
    await start.fill("2000-01-01T10:00");
    await button("Publish session").click();
    await dialog.locator(".note117").filter({hasText:/future time/}).waitFor();
    assert.deepEqual(writes,[]);
    const future=new Date(Date.now()+7*86400000).toISOString().slice(0,10)+"T12:30";
    await start.fill(future);
    expectedStart=await start.evaluate(n=>new Date(n.value).toISOString());
    await dialog.locator(".schedule117 select").selectOption("30");
    page.once("dialog",d=>d.accept());
    await button("Publish session").click();
    await dialog.locator(".hostLine117").filter({hasText:"GuestKnight"}).waitFor();
    assert.equal(await dialog.locator(".hostLine117 button").count(),0);
    await fits("Session host");
    host=false;
    await button("Refresh").click();
    await button("Join list").waitFor();
    assert.doesNotMatch(await dialog.innerText(),/GuestKnight|Cancel session/);
    await button("Join list").click();
    await dialog.locator(".note117").filter({hasText:/session changed/}).waitFor();
    assert.equal(event.joined,false);
    await button("Refresh").click();
    await button("Join list").click();
    await button("Leave list").waitFor();
    assert.equal(event.joined,true);
    await fits("Session signup");
    await button("Leave list").click();
    await button("Join list").waitFor();
    assert.equal(event.joined,false);

    host=true;
    await button("Refresh").click();
    page.once("dialog",d=>d.dismiss());
    await button("Cancel session").click();
    assert.deepEqual(writes,["schedule","join","join","leave"]);
    page.once("dialog",d=>d.accept());
    await button("Cancel session").click();
    await start.waitFor();
    assert.deepEqual(writes,["schedule","join","join","leave","cancel"]);
    host=false;
    await button("Close challenges").click();
    await dialog.waitFor({state:"hidden"});
    console.log("Daily founder score, friend points and founder session controls passed",page.viewportSize().width);
  }
  return {rpc,check};
};
