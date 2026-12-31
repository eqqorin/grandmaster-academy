importScripts("./worker118.js?v=291");
const prefix = "gm-academy:" + self.registration.scope + ":";
const cacheName = prefix + "359";
// Immutable, content-addressed public puzzles are reusable across app updates.
// Keep the list tied to the published dataset; never cache arbitrary URL patterns.
const packCache = prefix + "puzzle-packs-v1";
const packFiles = ["assets/packs97/p001-afa58dfa6cd0.json","assets/packs97/p002-c17a9fe9867a.json","assets/packs97/p003-af60e72c8962.json","assets/packs97/p004-aa114c4b7337.json","assets/packs97/p005-c9f725e893b6.json","assets/packs97/p006-0a9e026d9257.json","assets/packs97/p007-544e47ba7adf.json","assets/packs97/p008-15cdeb428386.json","assets/packs97/p009-9d7a2bdf9405.json","assets/packs97/p010-463b1005d289.json","assets/packs97/p011-262ef77baf9d.json","assets/packs97/p012-d68c14abb3ca.json","assets/packs97/p013-69ef80fb69d1.json","assets/packs97/p014-a54636e7b61d.json","assets/packs97/p015-01fe293704ea.json","assets/packs97/p016-2d46f10ca690.json","assets/packs97/p017-71d638538fd4.json","assets/packs97/p018-9573970a302c.json","assets/packs97/p019-d350b2d4d31f.json","assets/packs97/p020-8d1b97872394.json","assets/packs97/p021-2114ed01c02e.json","assets/packs97/p022-e5e4f033c26e.json","assets/packs97/p023-4813f2d6652e.json","assets/packs97/p024-7aaf4f1b88f4.json","assets/packs97/p025-fb35d0700834.json","assets/packs97/p026-c361fe1f6d8e.json","assets/packs97/p027-23ba28056ca7.json","assets/packs97/p028-ea3c66722ccc.json","assets/packs97/p029-aac64a22c452.json","assets/packs97/p030-744dcea90d62.json","assets/packs97/p031-2f6f7fc84aaf.json","assets/packs97/p032-a075e7ff6d45.json","assets/packs97/p033-23d5cabbcaf1.json","assets/packs97/p034-8e11806013c6.json","assets/packs97/p035-4b3f7445aeeb.json","assets/packs97/p036-9fdc0cd6695e.json","assets/packs97/p037-fc827962edb8.json","assets/packs97/p038-c50a99782e7e.json","assets/packs97/p039-3b508f81ebdc.json","assets/packs97/p040-5f2f808265f3.json","assets/packs97/p041-fe8f7f21f275.json","assets/packs97/p042-234af8399813.json","assets/packs97/p043-2bd83f9a3822.json","assets/packs97/p044-dff2d0f371c0.json","assets/packs97/p045-8021deb8c8a6.json","assets/packs97/p046-85269ab4f525.json","assets/packs97/p047-929303cdcd31.json","assets/packs97/p048-9d8436519d5c.json","assets/packs97/p049-2dd1cefe61c0.json","assets/packs97/p050-3d4f7719b671.json","assets/packs97/p051-4147f740f98f.json","assets/packs97/p052-7d883f0dd89f.json","assets/packs97/p053-bd79bac10d6a.json","assets/packs97/p054-8f5effda99f5.json","assets/packs97/p055-61b62b745ece.json","assets/packs97/p056-edda6c108c7c.json","assets/packs97/p057-4bf26384372f.json","assets/packs97/p058-e6c18f5456a1.json","assets/packs97/p059-d05d8729a877.json","assets/packs97/p060-a85691ffded1.json","assets/packs97/p061-c0f46acefa51.json","assets/packs97/p062-edcabb6531bd.json","assets/packs97/p063-74efc10d5acb.json","assets/packs97/p064-44aeeababeb9.json","assets/packs97/p065-f2354c76c0e4.json","assets/packs97/p066-93b52be733e9.json","assets/packs97/p067-17a78d81a545.json","assets/packs97/p068-ec723feff1d7.json","assets/packs97/p069-07c8c5293536.json","assets/packs97/p070-6937ffa96d5f.json","assets/packs97/p071-b0bffe46cddd.json","assets/packs97/p072-8d0868416918.json","assets/packs97/p073-a0825b9cecd9.json","assets/packs97/p074-69329ac79c4c.json","assets/packs97/p075-cf6b4bbb492c.json","assets/packs97/p076-5d194ec0cd3c.json","assets/packs97/p077-f0aa82b81d9a.json","assets/packs97/p078-da21a4d2f29c.json","assets/packs97/p079-d2221a909672.json","assets/packs97/p080-b894b60023b1.json","assets/packs97/p081-6c63607c584f.json","assets/packs97/p082-5e0e603c2eb7.json","assets/packs97/p083-8c7dd2cdda0c.json","assets/packs97/p084-74901edec38c.json","assets/packs97/p085-610685f3d3ee.json","assets/packs97/p086-29b4bfe2d02c.json","assets/packs97/p087-8381e3758d46.json","assets/packs97/p088-62840211b62e.json","assets/packs97/p089-89252cb19be5.json","assets/packs97/p090-ed3d550d7925.json","assets/packs97/p091-f3cff9c2e044.json","assets/packs97/p092-74ebd26c3558.json","assets/packs97/p093-fd773d0945f3.json","assets/packs97/p094-fe3f00b7785b.json","assets/packs97/p095-d029e35273a0.json","assets/packs97/p096-98991428cd7b.json","assets/packs97/p097-7b20e3e374b8.json","assets/packs97/p098-19d0ba2ade9d.json","assets/packs97/p099-33e51d37425a.json","assets/packs97/p100-d6a306a8b311.json","assets/packs97/p101-110f53f724f3.json","assets/packs97/p102-64fce24c7ceb.json","assets/packs97/p103-e78a68cba8c7.json","assets/packs97/p104-7d4dfa6f39e1.json"];

// Only these exact static URLs are eligible for caching. The install list is
// much smaller than this manifest. Never infer cacheability from an extension.
const files = [
  "src/coaching/member.js","src/coaching/coach.css","src/coaching/reviewPanel.js","src/coaching/client.js",
  "src/coaching/personalPuzzles.js","src/coaching/puzzleDialog.js","comeback/hints.mjs",
  "src/engine/stockfishAdapter.js","src/engine/engineAdapter.js?coach","src/engine/engineWorker.js",
  "src/engine/wasm/gma_engine.js","src/engine/wasm/gma_engine_bg.wasm",
  "src/engine/wasm/snippets/gma-engine-7c5076d9f389886c/inline0.js",
  "src/engine/wasm/snippets/gma-engine-7c5076d9f389886c/inline1.js",
  "src/engine/release.js","src/engine/engineAdapter.js?postgame","src/engine/telemetry.js",
  "src/engine/engineAdapter.js?diagnostics","src/engine/adminStats.js","src/engine/coachRoom.js",
  "src/engine/coachWorker.js","src/engine/smpPool.js","src/engine/smpHelper.js",
  "src/engine/sharedTable.js","src/engine/syzygy.js","src/engine/wasm/gma_shared.wasm",
  "quick/coachBoard.js","quick/coaches.css",
  "quick/drills338.js",
  "academy-shell.html", "quick/home.js", "quick/site.css", "quick/dispatch.js", "quick/restore.js", "quick/member.js", "quick/dm.woff2", "quick/reader.woff2", "quick/italic.woff2",
  "gm-stockfish.js", "src/engine/engineAdapter.js", "src/engine/variations.js", "src/engine/evaluationLog.js",
  "first324.js","base122-public323.css","academy122-public323.css","features123-public323.css","workspace269-public323.css",
  "inbox291.js","first-mate291.js","assets/guest-auth291.js","public291.css?v=323","support291.js",
  "home268.css?v=317", "home268.js?v=335", "academy269.css?v=274", "workspace269.css?v=345", "assets/gm268-dm-sans-normal.woff2", "assets/gm268-newsreader-normal.woff2", "assets/gm268-newsreader-italic.woff2", "assets/gm268-mark.svg", "assets/gm268-knight.jpg", "assets/gm268-knight-mobile.jpg", "assets/gm268-curriculum-small.jpg", "assets/curriculum-eb5722fcb3d2.jpg", "assets/bot124.webp",
  "friends266.js","friends266.css?v=267","grades266.mjs","comparison266.mjs","comparison266.css",
  "campaigns265.mjs","retention265.mjs","league265.mjs","engage265.js","campaigns265.css","league265.css","retention265.css","access265.css",
  "path264.mjs","habits264.mjs","habits264.css","decisions264.mjs","replay264.js","family263.mjs","skills264.mjs","drills264.mjs","studio264.css",
  "growth240.css","growth240.js","options240.js","plan240.js",
  "assets/ground233.js?v=328","assets/ground233.css?v=234","launch230.js?v=323","launch230.css","board-motion.js","move-guides225.js?v=318","move-guides225.css?v=318",
  "auth220.html", "member220.html", "setup220.html",
  "member269.js?v=293","home208.js?v=210","layout206.css?v=236","climb204.css","fit203.js?v=325","fit203.css","access202.js","access202.css",
  "public201.css","theme201.js","layout201.css?v=219",
  "metrics200.js","progress200.js","release200.css",
  "connection146.js", "connection146.css", "studio184.css?v=193", "analysis144.js", "decision194.js", "multi-engine144.js", "board-access144.js?v=180", "board-access144.css?v=167", "archive142.js?v=165", "tablebase-drill161.js", "positions143.js", "my-positions143.js", "position-key143.js", "assets/positions143/manifest.json?v=160", "weekly142.js", "coach-focus153.js", "analytics142.js", "analytics142.css", "dialogue142.js",
  "curriculum142.js", "curriculum142.css", "opening-guide142.js", "curriculum-bank142.js",
  "assets/masters142/index.json?v=160", "assets/masters142/sources.json?v=160",
  ...Array.from({length:120},(_,i)=>"assets/masters142/games-"+i+".json"),
  "learn141.js?v=170", "progress141.js", "strategy141.js", "social141.js", "social141.css",
  "masters141.js?v=142", "masters141.css", "master-scores141.js",
  "workspace140.js?v=195", "workspace140.css?v=212", "sync140.js?v=141", "studio140.js?v=185", "studio140.css",
  "studio-tree140.js", "coach140.js?v=195", "opening-coach182.js", "coach140.css?v=142", "engine140.js", "notebooks140.js",
  "return131.js?v=326", "age131.js?v=132",
  "fair126.js?v=186", "fair-report186.js", "fair-engine126.mjs?v=179",
  "LICENSES.md", "academy.js?v=170", "academy122.css?v=317",
  "account.js?v=220", "activity.js?v=122", "bindings218.js",
  "video228.js", "analytics115.js?v=125", "app.webmanifest?v=276", "appearance.js?v=185",
  "arena.js?v=284", "assets/a.tsv", "assets/academy-display-OFL.txt",
  "assets/academy-display-bold89.woff2", "assets/academy-display-italic89.woff2", "assets/academy-sans-400-90.woff2",
  "assets/academy-sans-700-90.woff2", "assets/academy-sans-OFL.txt", "assets/arena86.png?v=92",
  "assets/b.tsv", "assets/c.tsv", "assets/chess.mjs",
  "assets/d.tsv", "assets/e.tsv", "assets/flags-LICENSE.txt",
  "assets/lucide-LICENSE.txt", "assets/packs97/index.json?v=97", "assets/practice90.json",
  "assets/problems.json", "assets/review86.png?v=317",
  "assets/sf19/stockfish-19-lite-single.js", "assets/sf19/stockfish-19-lite-single.wasm",
  "assets/sf19/stockfish-19-single.js", "assets/sf19/stockfish-19-single.wasm",
  "base122.css?v=317",
  "board-colors.js?v=234", "boards.js?v=185",
  "books.js?v=65", "campaign-clock.js", "catalog.js?v=76",
  "challenge112.js?v=123", "cinematic.js", "clocks.js?v=94",
  "club117.js?v=170", "coach.js?v=97", "coach124.js?v=170",
  "coach99.js?v=170", "comeback.js?v=67", "community.js?v=347", "community347.css",
  "community122.css?v=317", "competition123.js?v=125", "config.js?v=warm1",
  "contact.js?v=123", "courses.js?v=83", "custom-board119.js?v=122",
  "custom-rules119.mjs?v=119", "custom-setup119.js?v=120", "custom119.js?v=123",
  "custom82.js?v=124", "daily.js?v=185", "dashboard.js?v=346", "club346.js", "club346.css", "cup348.js",
  "desk.js?v=66", "dna97.js?v=170",
  "double97.js?v=99", "duel113.js?v=125", "entry.js?v=206",
  "experience85.js?v=170", "extra97.js?v=97", "features123.css?v=317",
  "gallery.js?v=123", "games78.js?v=284", "ghost99.js?v=99",
  "growth115.js?v=185", "guess88.js?v=123", "health123.js?v=123", "vitals282.mjs", "assets/web-vitals282.mjs",
  "highlights123.js?v=123", "history80.js?v=123", "hub.js?v=125",
  "index.html", "insights85.js?v=170", "review-sample195.js", "journal84.js?v=123",
  "journey123.js?v=170", "landing86.js?v=335", "languages90.json?v=105",
  "lessons68.js?v=125", "library-data.js?v=76", "live-input.js?v=196", "live-input.js?v=238",
  "live-stream.js?v=196", "lobby.js?v=123", "locale90.js?v=291",
  "match-history97.js?v=97", "mate.js?v=123",
  "members81.js?v=220", "mentor80.js?v=170",
  "move-coach.js?v=176", "navigation.js?v=326", "online.js?v=125", "score-lines.js", "match-header-mh.js", "match-pgn.mjs", "match-replay.mjs", "speed196.js", "read-deadline178.js",
  "openings.js?v=206", "opponent88.js?v=123", "personal84.js?v=185",
  "pgn123.js?v=123", "pieces.js?v=318", "player113.js?v=125",
  "players.js?v=170", "positions113.js?v=113",
  "posters.js?v=91", "premove.js?v=139", "premove.js?v=238", "practice-bot139.js?v=177", "practice-history177.js", "handoff280.js?v=284", "practice-entry167.js?v=196", "adaptive172.js", "previous97.js?v=170",
  "profile-storage.js?v=109", "profile68.js?v=125", "profiles124.js?v=170",
  "push118.js?v=128", "puzzle-analysis97.css?v=97", "puzzle-analysis97.js?v=97",
  "puzzle-coordinates121.css?v=121", "puzzle-flow97.js?v=156", "puzzle-log99.js?v=170",
  "puzzle/", "puzzle/bank.js?v=65", "puzzle/guest90.js?v=93",
  "guest227.js?v=238", "puzzle/member.js?v=230", "puzzle/puzzle.css?v=184", "puzzle/puzzle.js?v=230",
  "queue99.js?v=125", "race99.js?v=129", "realms.js?v=82",
  "referral115.js?v=220", "repertoire.js", "resize123.css?v=158",
  "resize123.js?v=158", "result117.js?v=123", "review.js?v=195", "review.js?v=239", "review.js?v=331", "review.js?v=343", "review.js?v=344", "review145.js?v=331", "review-story.mjs", "week289.mjs", "adaptive290.mjs", "report239.js", "trainer.js", "devices246.js", "daily254.mjs", "weekly257.mjs", "recall258.js", "learning244.js", "learning244.css", "open-study243.js", "practice243.js", "study243.mjs", "practice243.css", "review145.js",
  "rewards115.js?v=128", "routes118.js?v=128", "royal124.js?v=213",
  "rush.js?v=185", "rush-practice187.js", "scan.js?v=66", "scout84.js?v=84",
  "second97-core.js?v=97", "second97.js?v=132", "share112.js?v=123",
  "showcase123.js?v=124", "signals125.js?v=125", "social113.js?v=113",
  "sound.js?v=234", "state84.js?v=84",
  "study.js?v=140", "table.js?v=66", "table93.js?v=324",
  "titles123.js?v=123", "training.js?v=123", "training117.js?v=170",
  "ui68.js?v=125",
  "worker118.js?v=291", "assets/180.png", "assets/gm-gold-180.png",
  "assets/192.png", "assets/512.png", "assets/64.png",
  "assets/Glossy%20Black%20and%20Gold%20Chess%20Set.png", "assets/court94.webp", "assets/emblems94.webp",
  "assets/flags80.svg", "assets/kingdom/badges.webp", "assets/kingdom/guardian.webp",
  "assets/kingdom/kingdom.webp", "assets/kingdom/palace.webp", "assets/kingdom/podium.webp",
  "assets/knight-study.svg", "assets/knight92.webp", "assets/lessons77.svg",
  "assets/royal-knights89.webp", "assets/royal-palace.svg", "assets/sculpt93.webp",
  "assets/study92.webp", "assets/twilight92.webp",
];
// Preserve offline access to the landing page, sign-in and protected puzzle
// redirect. Load the engine, training modules, images and datasets on demand.
const shell = new Set([
  "academy-shell.html", "quick/home.js", "quick/site.css", "quick/dispatch.js", "quick/restore.js", "quick/member.js", "quick/dm.woff2", "quick/reader.woff2", "quick/italic.woff2",
  "first324.js","base122-public323.css","academy122-public323.css","features123-public323.css","workspace269-public323.css",
  "activity.js", // Refresh the post-match invitation handler with this worker.
  "fit203.js","fit203.css", // Refresh the mobile match controls for returning players.
  "public291.css","support291.js","first-mate291.js","home268.css", "home268.js", "academy269.css", "workspace269.css", "assets/gm268-mark.svg",
  "assets/gm268-dm-sans-normal.woff2","assets/gm268-newsreader-normal.woff2","assets/gm268-newsreader-italic.woff2",
  "growth240.css",
  "assets/ground233.js","assets/ground233.css","launch230.js","launch230.css","board-motion.js","move-guides225.js","move-guides225.css",
  // Cache public sign-in assets for offline protected links. The page only
  // imports the controller and requests the dialog on an auth trigger.
  "puzzle/","puzzle/member.js","auth220.html","account.js","config.js","members81.js","age131.js",
  "features123.css","community122.css","studio184.css","layout201.css",
  "workspace140.css","connection146.css","board-access144.css",
  "return131.js", "index.html", "app.webmanifest", "assets/192.png", "assets/64.png",
  "base122.css","academy122.css","profile-storage.js","board-colors.js","pieces.js",
  "locale90.js","languages90.json","table93.js","referral115.js","landing86.js",
  "assets/academy-display-bold89.woff2", "assets/academy-display-italic89.woff2",
  "assets/academy-sans-400-90.woff2", "assets/academy-sans-700-90.woff2"
]);
const absolute = file => new URL(file, self.registration.scope).href;
const urls = new Set(files.map(absolute));
const packUrls = new Set(packFiles.map(absolute));
// Some modules share their import URLs across releases. On the first miss
// in a new worker version, bypass the browser's older HTTP cache for these.
function policy(url) {
  const {pathname, searchParams} = new URL(url);
  return pathname.endsWith(".js") || pathname.endsWith(".css") || !searchParams.has("v") ? "reload" : "default";
}
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const essential = [...new Map(files.filter(file=>shell.has(file.split("?")[0]))
      .map(file=>[file.split("?")[0],file])).values()];
    // Refresh the sign-in controller and dialog together on worker upgrades.
    for (const asset of ["account.js?v=220","auth220.html","locale90.js?v=291"]) {
      if (!essential.includes(asset)) throw Error("Missing sign-in asset: " + asset);
    }
    await cache.addAll(essential.map(file => {
      const url = absolute(file);
      return new Request(url, {credentials:"omit", priority:"low", cache:policy(url)});
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheName && name !== packCache)
          await caches.delete(name);
      try {
        const cache = await caches.open(packCache);
        for (const request of await cache.keys())
          if (!packUrls.has(request.url)) await cache.delete(request);
      } catch { /* Offline pack storage is optional. */ }
      await self.clients.claim();
    })(),
  ),
);
// A stalled connection must not prevent launching the installed app. Only the two
// public documents are eligible. Account and game traffic always bypass the cache.
async function documentOrShell(request, path) {
  let timer;
  try {
    const controller = new AbortController();
    // Fetch the static HTML independently of the browser's navigation stream.
    // Also bound the body read when a stalled fetch ignores cancellation.
    const deadline = new Promise(resolve => {
      timer = setTimeout(() => {
        resolve(null);
        controller.abort();
      }, 1500);
    });
    const document = fetch(request.url, {
      cache: "no-store",
      mode: "same-origin",
      signal: controller.signal,
    }).then(async response => {
      if (response.status !== 200 || response.redirected) return null;
      // Return the exact bytes we finished reading within the deadline. A
      // cloned response leaves a second stream to drain during navigation.
      const body = await response.arrayBuffer();
      if (!body.byteLength) return null;
      const headers = new Headers(response.headers);
      // Fetch has already decoded these static HTML bytes.
      headers.delete("content-encoding");
      headers.delete("content-length");
      return new Response(body, { headers });
    });
    const result = await Promise.race([document, deadline]);
    if (result) return result;
  } catch {
    // The cache holds only the two public HTML shells.
  } finally {
    clearTimeout(timer);
  }
  const shell = await caches.open(cacheName);
  return (await shell.match(new URL(path, self.registration.scope).href)) || Response.error();
}
// Store only complete responses for requested public assets. Cloning once
// lets the original stream reach the page while the cache write finishes.
async function asset(request, immutable=false) {
  // A suspended Cache Storage operation must not block static startup files.
  // Never use a late cache result to replace the network response or write it back.
  let cache, timer;
  try {
    const lookup = (async () => {
      const store = await caches.open(immutable ? packCache : cacheName);
      const hit = immutable && request.cache === "reload" ? undefined : await store.match(request);
      return {store, hit};
    })();
    const result = immutable ? await lookup : await Promise.race([
      lookup, new Promise(resolve => { timer = setTimeout(resolve, 1500); })
    ]);
    if (result?.hit) return {response:result.hit};
    cache = result?.store;
  } catch { /* Storage can be unavailable in a private session. */ }
  finally { if (timer !== undefined) clearTimeout(timer); }
  const response = await fetch(request, {credentials:"omit", cache:immutable && request.cache === "reload" ? "reload" : policy(request.url)});
  if (!cache || response.status !== 200 || response.redirected ||
      /\bprivate\b/i.test(response.headers.get("cache-control") || "")) return {response};
  return {response, saved:cache.put(request,response.clone())};
}
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.mode === "navigate" && event.request.method === "GET") {
    for (const path of ["./","index.html","academy-shell.html","puzzle/","puzzle/index.html"]) {
      if(new URL(path,self.registration.scope).href!==url.origin+url.pathname)continue;
      event.respondWith(documentOrShell(event.request,path.startsWith("puzzle/")?"puzzle/":path==="academy-shell.html"?path:"index.html"));
      return;
    }
  }
  const request = event.request;
  if (request.method !== "GET" || request.mode === "navigate" || (!urls.has(request.url) && !packUrls.has(request.url)) ||
      request.headers.has("authorization") || request.headers.has("range") ||
      request.headers.has("apikey")) return;
  const pending = asset(request,packUrls.has(request.url));
  event.respondWith(pending.then(result => result.response));
  // A quota failure must never prevent a game or an analysis from starting.
  event.waitUntil(pending.then(result => result.saved).catch(() => {}));
});
