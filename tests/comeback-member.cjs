// Reuse the synthetic signed-in session. Local assets only.
const { chromium } = require("playwright");
const check = require("./workspace140.cjs");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const width of [390, 1440]) {
      const { page, context, errors } = await check(browser, width, false, {
        live: true,
        practice: new Map(),
      });
      try {
        const id = "aaa00000-0000-4000-8000-000000000001";
        await page.route("**/functions/v1/comeback-create", (route) =>
          route.fulfill({ json: { id } }),
        );
        await page.evaluate(() => {
          window.page("settings");
          window.academyReview("1. f3 e5 2. g4 Qh4# 0-1", "w");
        });
        await page.locator(".graph288 input").waitFor({ timeout: 90000 });
        await page
          .locator(".tabs288")
          .getByRole("button", { name: "Moves", exact: true })
          .click();
        const trigger = page
          .getByText("Create & Share Comeback Challenge", { exact: true })
          .last();
        await trigger.waitFor({ timeout: 10000 });
        await trigger.click();
        const link = page.getByText("Play this comeback →");
        await link.waitFor({ timeout: 20000 });
        assert.equal(
          await link.getAttribute("href"),
          "https://gmacademy.app/comeback/?id=" + id,
        );
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
        assert.deepEqual(errors, []);
        console.log("PASS signed-in review creation", width);
        await page.evaluate(() => window.page("home"));
        await page
          .locator(
            (width <= 720 ? ".royal-bottom" : ".rail77") +
              ' [data-destination="lab"]',
          )
          .click();
        await page
          .locator('#tools62 [data-group][open] [data-page="dailyComeback"]')
          .click();
        await page.waitForURL("https://academy.test/comeback/daily/");
        await page.locator("#main #title").waitFor();
        await require("./footer270.cjs")(page, "Daily Comeback");
        assert.deepEqual(errors, []);
        console.log("PASS signed-in daily shortcut", width);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
