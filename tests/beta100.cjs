// Exercise the real signup dialog without ever creating an account or contacting Supabase.
const assert = require("node:assert/strict");

module.exports = async function beta100(browser, baseURL, width) {
  const base = new URL(baseURL), mobile = width < 721;
  assert.ok(base.protocol === "http:" && ["127.0.0.1","localhost","[::1]"].includes(base.hostname));
  const ctx = await browser.newContext({
    viewport:{width,height:mobile ? 844 : 900}, hasTouch:mobile, reducedMotion:"reduce",
    locale:"en-US", serviceWorkers:"block"
  });
  const rpc = "/rest/v1/rpc/academy_beta_status100";
  const errors = [];
  let state = "closed";
  try {
    await ctx.routeWebSocket(/.*/, socket => socket.close());
    await ctx.route("**/*", route => {
      const req = route.request(), url = new URL(req.url()), method = req.method();
      if (url.origin === base.origin && method === "GET") return route.continue();
      if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co")) return route.abort();
      const headers = {
        "access-control-allow-origin":base.origin, "access-control-allow-methods":"GET,POST,OPTIONS",
        "access-control-allow-headers":req.headers()["access-control-request-headers"] || "apikey,content-type,authorization",
        "content-type":"application/json", "cache-control":"no-store"
      };
      if (method === "OPTIONS") return route.fulfill({status:204, headers});
      if (url.pathname === "/auth/v1/settings" && method === "GET")
        return route.fulfill({headers, json:{external:{google:true}}});
      if (url.pathname === rpc && method === "POST") {
        if (state === "offline") return route.fulfill({status:503, headers, json:{message:"Unavailable"}});
        return route.fulfill({headers, json:{state}});
      }
      if (url.pathname.startsWith("/auth/") || url.pathname.endsWith("/academy_beta100"))
        errors.push("Unexpected request to "+url.pathname);
      return route.abort();
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(7500);
    page.on("pageerror", error => errors.push(error.message));
    const loc = selector => page.locator(selector);
    const notice = loc("#access90 .betaNotice"), info = loc("#betaInfo");
    async function privateCounts() {
      assert.equal(await notice.locator("#betaCount,.betaSpots,.betaCount100,progress,[role=progressbar]").count(),0);
      assert.doesNotMatch(await notice.innerText(),/spots? left|\d+\s*(?:\/|of)\s*\d+|\d+\s+spots?\b/i);
    }
    const visible = node => node.waitFor({state:"visible"});
    const hidden = node => node.waitFor({state:"hidden"});
    const join = () => page.goto(new URL("beta/?source=preview",base).href,{waitUntil:"commit"});
    const reopen = () => loc("#landing86 [data-auth=join]").first().click();
    const close = async () => {
      await loc("#dismissAccount90").click();
      await hidden(loc("#access90"));
      await page.waitForURL(baseURL);
    };
    async function signup(next, action) {
      state = next;
      const [response] = await Promise.all([
        page.waitForResponse(res => new URL(res.url()).pathname === rpc && res.request().method() === "POST"),
        action()
      ]);
      assert.equal(response.status(), next === "offline" ? 503 : 200);
      await visible(loc("#access90[open] #registerPlayer"));
      await visible(loc("#access90 #email"));
      await visible(loc("#access90 #playerPassword[autocomplete=new-password]"));
      assert.ok(await loc("#registerPlayer").isEnabled());
    }
    async function fits() {
      const overflow = await loc("#access90").evaluate(el => el.scrollWidth - el.clientWidth);
      assert.ok(overflow <= 2, "Signup overflows by "+overflow+"px at width "+width);
    }

    await signup("closed", join);
    await page.waitForURL(baseURL+"?join=1");
    await visible(info.filter({hasText:/applications aren.t open yet/i}));
    await privateCounts();
    assert.equal(await notice.locator("button:visible, input:visible, a:visible").count(),0);
    await fits();
    await loc("#switchAuth").click();
    await visible(loc("#passwordLogin"));
    await hidden(notice);
    await close();

    await require("./reddit127.cjs")(page,"#landing86");
    await loc("#theme90").click();
    await visible(loc("body[data-public-theme=light]"));
    await signup("open", reopen);
    await visible(info.filter({hasText:/application opens automatically/i}));
    assert.match(await info.innerText(),/worldwide.*18\+.*receive USD via PayPal.*\$5 USD per approved test/i);
    await privateCounts();
    assert.equal(await notice.locator("input, button, a").count(),0);
    await fits();
    state = "full";
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await hidden(notice);
    await visible(loc("#registerPlayer"));
    await close();

    // An approval in another tab must invalidate the formerly open offer.
    await signup("full", reopen);
    await hidden(notice);
    await close();
    await signup("full", join);
    await hidden(notice);
    await close();
    await signup("open", reopen);
    await visible(info.filter({hasText:/application opens automatically/i}));
    await close();
    await signup("offline", reopen);
    await hidden(notice);
    await fits();
    assert.deepEqual(errors, []);
    console.log("BETA PASS",width,"closed, login, light, private counts, full, fresh visit, unavailable");
  } finally {
    await ctx.close();
  }
  const member = require("./member98.cjs");
  for(const state of ["open","full","email","google","apple","tester","manager"])await member(browser,baseURL,width,state);
};
