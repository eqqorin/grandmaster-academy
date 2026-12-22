module.exports=async (page,assert)=>{
  const at=s=>page.locator(s);
  await at("#xpLevel124").filter({hasText:/Level \d+/}).waitFor();
  await at("#presence124").filter({hasText:"7 online · 0 live games"}).waitFor();
  assert.match(await at("#xpTotal124").textContent(),/XP/);
  await require("./reddit127.cjs")(page,"#home");
  await at("#live124").click();
  await at("#pulse124 #games124").filter({hasText:"2 completed"}).waitFor();
  assert.ok(await at("#weekly124").isVisible());
  assert.doesNotMatch(await at("#pulse124").innerText(),/sprint/i);
  await at("#live124").click();
  await at("#adjust124").click();
  await at("#first124").selectOption("training");
  await at("#layout124 input[name=recent]").uncheck();
  await at("#layout124 [value=apply]").click();
  await at("#archive78").waitFor({state:"hidden"});
  assert.ok(await page.evaluate(()=>document.querySelector("#recommend78").getBoundingClientRect().top<
    document.querySelector(".play78").getBoundingClientRect().top));
  await at("#adjust124").click();
  await at("#layout124 [value=reset]").click();
  await at("#archive78").waitFor();
  assert.match(await at("#recommend78").getAttribute("data-bot124"),/^(guardian|trickster|raider|strategist)$/);
  assert.equal(await at("#ghost124,#labGhost124,#sprintBrief124,#pulseRanks124").count(),0);
  assert.equal(await at("#raceLaunch99").count(),1);
  const deck=await at("#dashboard62 .deck78").evaluate(d=>({
    areas:getComputedStyle(d).gridTemplateAreas,
    gap:d.clientWidth-d.querySelector(".play78").getBoundingClientRect().width
  }));
  assert.doesNotMatch(deck.areas,/shorts/);
  assert.ok(deck.gap<4,"Play should fill the vacated space");
  console.log("Member dashboard, Reddit, counts and compact layout passed",page.viewportSize().width);
};
