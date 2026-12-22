// Uses the local member98 mock account. Never contact another Academy player.
module.exports=async function mail112(page,assert){
  const el=selector=>page.locator(selector);
  const modal=el("#messages112");
  const fits=async()=>assert.equal(await modal.evaluate(root=>
    root.clientWidth+1>=root.scrollWidth && root.getBoundingClientRect().right<=innerWidth+1 &&
    root.querySelector("#dmBody112").getBoundingClientRect().bottom<=innerHeight+1),true);
  await el("#reply112").click();
  await el("#mailFeed112 .mailWelcome112").waitFor({state:"visible"});
  assert.match(await el("#mailFeed112").innerText(),/TestKnight/);
  assert.equal(await el("#messages112 .mailFounder112").isVisible(),true);
  await fits();
  await el("#dmChallenge112").click();
  await el("#challenge112[open] [data-clock='180+2']").click();
  assert.equal(await el("#challenge112 [data-clock='180+2']").getAttribute("aria-pressed"),"true");
  await el("#challenge112 [aria-label='Close challenge']").click();
  await el("#challenge112").waitFor({state:"hidden"});
  await el("#dmShare112").click();
  await modal.getByRole("button",{name:"Share puzzle",exact:true}).click();
  await el("#share112[open] .sSend112").waitFor({state:"visible"});
  await el("#share112 .sClose112").click();
  await el("#share112").waitFor({state:"hidden"});
  const reply="Thanks! <em>Ready to play.</em>";
  await el("#dmBody112").fill(reply);
  await el("#dmSend112").click();
  const sent=el("#mailFeed112 .mine112 p").filter({hasText:reply});
  await sent.waitFor({state:"visible"});
  assert.equal(await sent.locator("em").count(),0);
  assert.equal(await el("#dmBody112").inputValue(),"");
  await el("#dmBack112").click();
  await el("#mailFeed112 button[data-handle='Eqqo']").click();
  await sent.waitFor({state:"visible"});
  assert.equal(await sent.count(),1);
  await fits();
  await el("#mailClose112").click();
  await modal.waitFor({state:"hidden"});
  console.log("Direct message, challenge, share picker, and inbox passed",page.viewportSize().width);
};
