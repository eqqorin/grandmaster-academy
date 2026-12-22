module.exports=async (page,assert)=>{
  const at=s=>page.locator(s);
  await at("#xpLevel124").filter({hasText:/Level \d+/}).waitFor();
  await at("#presence124").filter({hasText:"7 online · 0 live games"}).waitFor();
  assert.match(await at("#xpTotal124").textContent(),/XP/);
  await at("#live124").click();
  await at("#pulse124 #games124").filter({hasText:"2 completed"}).waitFor();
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
  await at("#ghost124").click();
  await at("#raceBegin99").click();
  await at("#racePace124 progress").waitFor();
  for(const sq of ["e1","e8"])await at('#raceBoard99 [data-square="'+sq+'"]').click();
  assert.match(await at("#raceScores99").innerText(),/22\.000 s/);
  assert.equal(await at("#raceLink99").count(),0);
  await at("#race99 header button").click();
  assert.equal(await at("#youtubeHome108 [data-state=ready]").count(),1);
  console.log("Member dashboard, counts, ghost and layout passed",page.viewportSize().width);
};
