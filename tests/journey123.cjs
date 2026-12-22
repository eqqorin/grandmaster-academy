// Use after member98's mocked membership check. No access to a live profile.
const assert=require("node:assert/strict");
module.exports=async function journey(page,firstVisit){
  const u=new URL(page.url());
  assert.ok(u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname));
  const find=s=>page.locator(s);
  await find("#journey123").waitFor();
  assert.equal(await find("#check123").isVisible(),false);
  const open=firstVisit?"#welcome84 .intro123":"#journey123 .path123";
  await find(open).click();
  for(const [i,n] of [1,0,0].entries()){
    await find('#check123 [data-answer123="'+n+'"]').click();
    assert.equal(await find("#check123 .diagram123 > span").count(),64);
    assert.equal(await find("#check123 .answers123 button:disabled").count(),3);
    const fit=await find("#check123").evaluate(d=>d.scrollWidth<=d.clientWidth+1);
    assert.ok(fit,"Skill check must fit the dialog");
    await find("#check123 .gold123").click();
  }
  assert.match(await find("#check123").innerText(),/2 of 3 correct/);
  assert.match(await find("#check123").innerText(),/Your path · Tactics/);
  await find("#check123 .close115").click();
  await find(open).click();
  assert.equal(await find("#applyPath123").isVisible(),true);
  await find("#check123 .close115").click();
  await find("#missionsToggle123").click();
  assert.equal(await find("#missions123 [data-mission123]").count(),3);
  assert.ok(await find("#journey123").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await find("#missionsToggle123").click();
  console.log("Skill check and daily missions passed",page.viewportSize().width);
};
