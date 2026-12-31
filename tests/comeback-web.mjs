import { chromium, webkit } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { position } from "../supabase/functions/comeback-create/validate.mjs";
const browser = process.env.ENGINE==="webkit" ? await webkit.launch() : await chromium.launch({ channel: "chrome" });
const origin = "http://127.0.0.1:8130",
  id = "aaa00000-0000-4000-8000-000000000001";
const daily = [
  ...readFileSync(
    "supabase/migrations/20261231102000_shared_comebacks.sql",
    "utf8",
  ).matchAll(/^\((\d), '([^']+)', (-?\d+), (\d+), '([^']+)'/gm),
].map(([, i, fen, cp, odds, opening]) => ({
  id,
  fen,
  player_color: fen.split(" ")[1],
  is_daily: true,
  daily_date: "2000-01-0" + (+i + 1),
  title: "A pawn down in the " + opening,
  survival_probability: +odds,
  saves_count: 0,
  attempts_count: 0,
}));
let fixture = daily[0],
  log = [],
  errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
    acceptDownloads: true,
  });
  page.setDefaultTimeout(14500);
  page.on("pageerror", (err) => {
    errors.push(err.message);
    console.log(err.message);
  });
  page.on("console", (m) => {
    if (m.text().includes("Content Security Policy")) errors.push(m.text());
    if (m.type() === "error") console.log(m.text().slice(0, 148));
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async (o) => {
        window.lastShare = o.text;
      },
    });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (s) => {
          window.copied = s;
        },
      },
    });
  });
  await page.route("https://*.supabase.co/**", async (route) => {
    const r = route.request();
    let body;
    if (r.url().includes("daily_comeback")) body = id;
    else if (r.url().includes("record_comeback_attempt")) {
      log.push(r.postDataJSON());
      body = null;
    } else if (r.url().includes("comeback_challenges")) body = [fixture];
    else if (r.url().includes("comeback-create")) {
      const pos = position(Chess, r.postDataJSON());
      fixture = {
        ...daily[0],
        fen: pos.p_fen,
        is_daily: false,
        player_color: pos.p_fen.split(" ")[1] === "w" ? "b" : "w",
      };
      body = { id };
    } else return route.fulfill({json:{}});
    await route.fulfill({ json: body });
  });
  const ready = () => page.getByText("Your move", { exact: true }).waitFor();
  const go = async () => {
    await page.goto(origin + "/comeback/daily/");
    await ready();
  };
  await go();
  const image = await page.evaluate(async (c) => {
    const f = await (await import("/comeback/card.mjs")).card(c);
    const bmp = await createImageBitmap(f);
    return [bmp.width, bmp.height];
  }, fixture);
  assert.deepEqual(image, [1200, 630]);
  console.log("PASS dynamic share card");
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await page.locator("#resign").click();
  await page.getByText("Try another line.").waitFor();
  fixture = daily[1];
  await go();
  assert.equal(
    await page.locator("#board button").first().getAttribute("data-square"),
    "h1",
  );
  await page.locator("[data-square=e7]").click();
  await page.locator("[data-square=e5]").click();
  await page.waitForFunction(
    () =>
      document.querySelector("#board").dataset.fen.endsWith(" 5") &&
      document.querySelector("#status").textContent === "Your move",
  );
  console.log("black replies passed");
  for (const [to, result] of [
    ["g7", "Comeback complete!"],
    ["f7", "You held the draw!"],
  ]) {
    fixture = { ...daily[0], fen: "7k/8/5KQ1/8/8/8/8/8 w - - 0 1" };
    await go();
    for (const s of ["g6", to])
      await page.locator("[data-square=" + s + "]").click();
    await page.getByText(result).waitFor();
    await page.locator("#friend").click();
    assert.equal(
      await page.evaluate(() => window.lastShare),
      "Crownforge gave me a 12% chance to survive this lost position on GM Academy—and I saved it. Can you? https://gmacademy.app/comeback/0/?id=" +
        id,
    );
    await page.getByText(/Saved from/).waitFor();
  }
  assert.deepEqual(
    log.map((l) => l.succeeded),
    [false, true, true],
  );
  console.log("results PASS");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/");
  await page.locator("[data-comeback]").click();
  assert.equal(
    await page.getByText("Play the Daily Comeback →").getAttribute("href"),
    "/comeback/daily/",
  );
  await page.locator("#closeReview").click();
  await page.locator("button.tool[data-review]").click();
  await page.locator("#notation").fill("1. f3 e5 2. g4 Qh4# 0-1");
  await page.locator("#analyze").click();
  await page
    .getByText("Create & Share Comeback Challenge")
    .waitFor({ timeout: 30000 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );

  await page.getByText("Create & Share Comeback Challenge").click();
  await page.getByText("Challenge link copied.").waitFor();
  const url = await page.evaluate(() => window.copied);
  assert.equal(url, "https://gmacademy.app/comeback/?id=" + id);
  await page.goto(url.replace("https://gmacademy.app", origin));
  await page.waitForFunction(() =>
    ["Your move", "Checkmate"].includes(
      document.querySelector("#status").textContent,
    ),
  );
  assert(await page.locator("#board").getAttribute("data-fen"));
  console.log("Share + Crownforge-first PASS");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
