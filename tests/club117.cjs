// Only used by the intercepted member98 browser suite. No sessions, challenges
// or signups leave this fixture. Roles here represent two separate server views.
const assert=require("node:assert/strict");

module.exports=function club117(_handle,admin){
  const id="d444f07b-af22-4816-aa29-100beeeae861";
  let host=false,event=null,expectedStart,expired=true;
  const writes=[];
  function rpc({op,payload}){
    if(op==="home"){
      assert.deepEqual(payload,{});
      return admin?{admin:true,host:false,event:null,pending:0,tickets:0}:{event:null,apply:false};
    }
    assert.notEqual(op,"scores","Retired rivalry data must not be loaded");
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
    assert.equal(await page.locator("[data-club117=daily]").count(),0);
    await page.evaluate(()=>window.page("circle"));
    assert.equal(await page.locator("[data-club117=friends]").count(),0);
    assert.doesNotMatch(await page.locator("#circle").innerText(),/Friend rivalries/);
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent("club117",{detail:"friends"})));
    assert.ok(await dialog.isHidden());
    const open=()=>page.locator("#circle [data-club117=session]").click();
    const fits=async label=>{
      const dims=await dialog.evaluate(d=>[d.clientWidth,d.scrollWidth,innerWidth]);
      assert.ok(dims[1]<=dims[0]+1&&dims[0]<=dims[2],label+" overflowed "+dims);
    };
    await open();
    await dialog.getByRole("heading",{name:"Founder’s Challenge"}).waitFor();
    assert.equal(await tab("daily").count(),0);
    assert.equal(await tab("friends").count(),0);
    assert.equal(await dialog.locator(".rivals117").count(),0);
    await tab("training").click();
    await dialog.locator(".training117 .mastery117").waitFor();
    await dialog.locator(".weeklyTraining117").waitFor();
    await fits("Training");

    // First the host schedules a session, then a second player sees it.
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

    // The host can still open a direct challenge from a live session.
    host=true;
    event.live=true;
    await button("Refresh").click();
    await dialog.locator(".hostLine117 button").click();
    await page.locator("#challengeTitle112").filter({hasText:"Challenge GuestKnight"}).waitFor();
    await page.locator("#challenge112 [aria-label='Close challenge']").click();
    await page.locator("#challenge112").waitFor({state:"detached"});
    await open();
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
    await page.evaluate(()=>window.page("home"));
    console.log("Rivalry removal, training and founder session controls passed",page.viewportSize().width);
  }
  return {rpc,check};
};
