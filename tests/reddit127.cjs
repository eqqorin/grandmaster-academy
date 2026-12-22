const assert = require("node:assert/strict");

module.exports = async function checkReddit(page, root) {
  const url = "https://www.reddit.com/r/GrandmasterAcademy/";
  const ctx = page.context(), original = page.url();
  const link = page.locator(root).getByRole("link", {name:/Reddit.*r\/GrandmasterAcademy/});
  await link.waitFor({state:"visible"});
  assert.equal(await link.getAttribute("href"), url);
  assert.equal(await link.getAttribute("target"), "_blank");
  assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
  const box = await link.boundingBox();
  assert.ok(box.height >= 44 && box.x >= 0 && box.x + box.width <= page.viewportSize().width + 1);
  // Check navigation with a local response, without contacting Reddit from CI.
  const stub = route => route.fulfill({contentType:"text/html", body:"<title>Community</title>"});
  await ctx.route(url,stub);
  try {
    const [tab] = await Promise.all([ctx.waitForEvent("page",{timeout:8500}),link.click()]);
    await tab.waitForURL(url,{timeout:8500});
    assert.equal(await tab.evaluate(()=>window.opener === null),true);
    await tab.close();
    assert.equal(page.url(),original);
    console.log("Reddit link passed",root,page.viewportSize().width);
  } finally {
    await ctx.unroute(url,stub);
  }
};
