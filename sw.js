importScripts("./worker118.js?v=119");
const prefix = "gm-academy:" + self.registration.scope + ":";
const cacheName = prefix + "156";
// Only these exact static URLs are eligible for caching. The install list is
// much smaller than this manifest. Never infer cacheability from an extension.
const files = [
  "connection146.js", "connection146.css", "analysis144.js", "multi-engine144.js", "board-access144.js", "board-access144.css", "archive142.js", "positions143.js", "my-positions143.js", "position-key143.js", "assets/positions143/manifest.json", "weekly142.js", "coach-focus153.js", "analytics142.js", "analytics142.css", "dialogue142.js",
  "curriculum142.js", "curriculum142.css", "opening-guide142.js", "curriculum-bank142.js",
  "assets/masters142/index.json", "assets/masters142/sources.json",
  ...Array.from({length:102},(_,i)=>"assets/masters142/games-"+i+".json"),
  "learn141.js", "progress141.js", "strategy141.js", "social141.js", "social141.css",
  "masters141.js?v=142", "masters141.css", "master-scores141.js",
  "workspace140.js?v=153", "workspace140.css?v=154", "sync140.js?v=141", "studio140.js?v=144", "studio140.css",
  "studio-tree140.js", "coach140.js?v=153", "coach140.css?v=142", "engine140.js", "notebooks140.js",
  "return131.js?v=131", "adult131.js?v=131", "age131.js?v=132",
  "fair126.js?v=133", "fair-engine126.mjs?v=133",
  "LICENSES.md", "academy.js?v=156", "academy122.css?v=122",
  "account.js?v=123", "activity.js?v=122", "admin116.js?v=130",
  "analytics115.js?v=125", "app.webmanifest?v=60", "appearance.js?v=139",
  "arena.js?v=139", "assets/a.tsv", "assets/academy-display-OFL.txt",
  "assets/academy-display-bold89.woff2", "assets/academy-display-italic89.woff2", "assets/academy-sans-400-90.woff2",
  "assets/academy-sans-700-90.woff2", "assets/academy-sans-OFL.txt", "assets/arena86.png?v=92",
  "assets/b.tsv", "assets/c.tsv", "assets/chess.mjs",
  "assets/d.tsv", "assets/e.tsv", "assets/flags-LICENSE.txt",
  "assets/lucide-LICENSE.txt", "assets/packs97/index.json?v=97", "assets/practice90.json",
  "assets/problems.json", "assets/review86.png?v=92",
  "assets/sf19/stockfish-19-lite-single.js", "assets/sf19/stockfish-19-lite-single.wasm",
  "assets/sf19/stockfish-19-single.js", "assets/sf19/stockfish-19-single.wasm",
  "base122.css?v=122", "beta-account100.js?v=123", "beta-status100.js?v=132",
  "beta115.js?v=123", "board-colors.js?v=91", "boards.js?v=132",
  "books.js?v=65", "campaign-clock.js", "catalog.js?v=76",
  "challenge112.js?v=123", "cinematic.js", "clocks.js?v=94",
  "club117.js?v=129", "coach.js?v=97", "coach124.js?v=125",
  "coach99.js?v=125", "comeback.js?v=67", "community.js?v=125",
  "community122.css?v=129", "competition123.js?v=125", "config.js?v=warm1",
  "contact.js?v=123", "courses.js?v=83", "custom-board119.js?v=122",
  "custom-rules119.mjs?v=119", "custom-setup119.js?v=120", "custom119.js?v=123",
  "custom82.js?v=124", "daily.js?v=125", "dashboard.js?v=139",
  "desk.js?v=66", "discord-admin.js?v=123", "dna97.js?v=125",
  "double97.js?v=99", "duel113.js?v=125", "entry.js?v=123",
  "experience85.js?v=125", "extra97.js?v=97", "features123.css?v=138",
  "gallery.js?v=123", "games78.js?v=125", "ghost99.js?v=99",
  "growth115.js?v=138", "guess88.js?v=123", "health123.js?v=123",
  "highlights123.js?v=123", "history80.js?v=123", "hub.js?v=125",
  "index.html", "insights85.js?v=125", "journal84.js?v=123",
  "journey123.js?v=125", "landing86.js?v=129", "languages90.json?v=105",
  "lessons68.js?v=125", "library-data.js?v=76", "live-input.js?v=117",
  "live-stream.js?v=73", "lobby.js?v=123", "locale90.js?v=105",
  "lounge96.js?v=125", "match-history97.js?v=97", "mate.js?v=123",
  "members81.js?v=131", "mentor80.js?v=125", "messages112.js?v=125",
  "move-coach.js?v=75", "navigation.js?v=140", "online.js?v=125",
  "openings.js?v=125", "opponent88.js?v=123", "personal84.js?v=125",
  "pgn123.js?v=123", "pieces.js?v=93", "player113.js?v=125",
  "players.js?v=131", "playtest104.js?v=105", "positions113.js?v=113",
  "posters.js?v=91", "premove.js?v=139", "practice-bot139.js", "previous97.js?v=125",
  "profile-storage.js?v=109", "profile68.js?v=125", "profiles124.js?v=125",
  "push118.js?v=128", "puzzle-analysis97.css?v=97", "puzzle-analysis97.js?v=97",
  "puzzle-coordinates121.css?v=121", "puzzle-flow97.js?v=156", "puzzle-log99.js?v=125",
  "puzzle/", "puzzle/bank.js?v=65", "puzzle/guest90.js?v=93",
  "puzzle/member.js?v=129", "puzzle/puzzle.css?v=94", "puzzle/puzzle.js?v=125",
  "queue99.js?v=125", "race99.js?v=129", "realms.js?v=82",
  "referral115.js?v=123", "repertoire.js", "resize123.css?v=123",
  "resize123.js?v=123", "result117.js?v=123", "review.js?v=145", "review145.js",
  "rewards115.js?v=128", "routes118.js?v=128", "royal124.js?v=128",
  "rush.js?v=125", "scan.js?v=66", "scout84.js?v=84",
  "second97-core.js?v=97", "second97.js?v=132", "share112.js?v=123",
  "showcase123.js?v=124", "signals125.js?v=125", "social113.js?v=113",
  "sound.js?v=117", "state84.js?v=84",
  "study.js?v=140", "table.js?v=66", "table93.js?v=93",
  "titles123.js?v=123", "training.js?v=123", "training117.js?v=125",
  "ui68.js?v=125", "voice96.js?v=131", "weekly115.js?v=125",
  "worker118.js?v=119", "assets/180.png",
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
  "return131.js", "age131.js",
  "index.html", "puzzle/", "app.webmanifest", "assets/192.png", "assets/64.png",
  "workspace140.css", "connection146.css", "board-access144.css", "board-access144.js", "base122.css", "academy122.css", "community122.css", "features123.css",
  "puzzle/puzzle.css", "puzzle-analysis97.css", "puzzle-coordinates121.css", "resize123.css",
  "profile-storage.js", "board-colors.js", "pieces.js", "locale90.js", "languages90.json",
  "table93.js", "referral115.js", "landing86.js", "account.js", "members81.js",
  "beta-account100.js", "beta-status100.js", "playtest104.js", "config.js",
  "puzzle/member.js", "resize123.js",
  "assets/academy-display-bold89.woff2", "assets/academy-display-italic89.woff2",
  "assets/academy-sans-400-90.woff2", "assets/academy-sans-700-90.woff2"
]);
const absolute = file => new URL(file, self.registration.scope).href;
const urls = new Set(files.map(absolute));
// Some modules share their import URLs across releases. On the first miss
// in a new worker version, bypass the browser's older HTTP cache for these.
function policy(url) {
  const {pathname, searchParams} = new URL(url);
  return !searchParams.has("v") || /\/(?:account|online|live-input|lounge96|messages112|contact|gallery|arena|training|rush|academy|custom82|player113|puzzle-analysis97|extra97)\.js$/.test(pathname)
    ? "reload" : "default";
}
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const essential = files.filter(file => shell.has(file.split("?")[0]));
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
        if (name.startsWith(prefix) && name !== cacheName)
          await caches.delete(name);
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
      }, 250);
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
async function asset(request) {
  let cache;
  try {
    cache = await caches.open(cacheName);
    const hit = await cache.match(request);
    if (hit) return {response:hit};
  } catch { /* Storage can be unavailable in a private session. */ }
  const response = await fetch(request, {credentials:"omit", cache:policy(request.url)});
  if (!cache || response.status !== 200 || response.redirected ||
      /\bprivate\b/i.test(response.headers.get("cache-control") || "")) return {response};
  return {response, saved:cache.put(request,response.clone())};
}
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.mode === "navigate" && event.request.method === "GET") {
    for (const path of ["./","index.html","puzzle/","puzzle/index.html"]) {
      if(new URL(path,self.registration.scope).href!==url.origin+url.pathname)continue;
      event.respondWith(documentOrShell(event.request,path.startsWith("puzzle/")?"puzzle/":"index.html"));
      return;
    }
  }
  const request = event.request;
  if (request.method !== "GET" || request.mode === "navigate" || !urls.has(request.url) ||
      request.headers.has("authorization") || request.headers.has("range") ||
      request.headers.has("apikey")) return;
  const pending = asset(request);
  event.respondWith(pending.then(result => result.response));
  // A quota failure must never prevent a game or an analysis from starting.
  event.waitUntil(pending.then(result => result.saved).catch(() => {}));
});
