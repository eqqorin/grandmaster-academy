module.exports=async function coach124(page,assert){
  const panel=page.locator("#coach124"),toggle=panel.locator("#coachToggle124");
  await toggle.waitFor();
  await toggle.click();
  const actions=panel.locator(".coachTasks124 button");
  assert.equal(await actions.count(),3);
  assert.match(await actions.nth(0).innerText(),/Three puzzles/i);
  assert.match(await actions.nth(1).innerText(),/Lesson/i);
  assert.match(await actions.nth(2).innerText(),/Practice match/i);
  assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"coaching plan should fit on the dashboard");
  await toggle.click();
  assert.equal(await panel.locator("#coachSteps124").isVisible(),false);
  console.log("Adaptive coach layout and three practice choices passed",page.viewportSize().width);
};
