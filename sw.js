importScripts("./worker118.js?v=119");
const prefix = "gm-academy:" + self.registration.scope + ":";
const cacheName = prefix + "121";
const files = [
  "puzzle-coordinates121.css?v=121",
  "custom119.js?v=120","custom119.css?v=119","custom-rules119.mjs?v=119",
  "custom-setup119.js?v=120","custom-setup119.css?v=120","custom-board119.js?v=119","custom-board119.css?v=119",
  "push118.js?v=118","push118.css?v=118","routes118.js?v=119","worker118.js?v=119",
  "club117.js?v=121","club117.css?v=117","result117.js?v=117","play117.css?v=117",
  "training117.js?v=121","training117.css?v=117",
  "growth115.js?v=121","growth115.css?v=115","weekly115.js?v=121","weekly115.css?v=115",
  "rewards115.js?v=117","rewards115.css?v=117",
  "admin116.js?v=116","admin116.css?v=116",
  ...["referral115","analytics115","beta115"].flatMap(k=>[k+".js?v=115",k+".css?v=115"]),
  ...["messages112","social113","player113","positions113","duel113"].flatMap(k=>[k+".js?v=113",k+".css?v=113"]),
  "chat112.css?v=112",
  ...["share112","challenge112"].flatMap(k=>[k+".js?v=112",k+".css?v=112"]),
  "youtube106.js?v=117","youtube106.css?v=114",
  "playtest104.js?v=105","playtest104.css?v=104",
  "beta-account100.css?v=100","beta-account100.js?v=117","beta-status100.js?v=102",
  ...["coach99","ghost99","puzzle-log99","queue99","race99"].flatMap(k=>[k+".js?v=99",k+".css?v=99"]),
  "previous97.js?v=99","puzzle-analysis97.js?v=97","puzzle-analysis97.css?v=97",
  "academy97.css?v=97","dna97.css?v=97","double97.css?v=99","second97.css?v=97",
  "dna97.js?v=99","double97.js?v=99","second97.js?v=97","second97-core.js?v=97",
  "match-history97.js?v=97","puzzle-flow97.js?v=98","extra97.js?v=97",
  // Only the small catalog belongs in the offline shell. Individual training packs load on demand.
  "assets/packs97/index.json?v=97",
  "rooms96.css?v=96","lounge96.js?v=113","voice96.js?v=99",
  "members94.css?v=94","assets/court94.webp","assets/emblems94.webp",
  "finish92.css?v=93","table93.js?v=93","assets/sculpt93.webp","assets/twilight92.webp","assets/knight92.webp","assets/study92.webp",
  "board-colors.js?v=91",
  "assets/royal-knights89.webp","assets/academy-display-bold89.woff2","assets/academy-display-italic89.woff2",
  "assets/academy-display-OFL.txt","assets/lucide-LICENSE.txt",
  "academy88.css?v=89","guess88.js?v=99","opponent88.js?v=99",
  "landing86.css?v=102","locale90.js?v=105","assets/practice90.json","languages90.json?v=105","landing86.js?v=99",
  "assets/academy-sans-400-90.woff2","assets/academy-sans-700-90.woff2","assets/academy-sans-OFL.txt","assets/arena86.png?v=92","assets/review86.png?v=92",
  "experience85.css?v=85","experience85.js?v=118","insights85.js?v=99",
  "coach84.css?v=84","state84.js?v=84","personal84.js?v=121","scout84.js?v=84","journal84.js?v=104",
  "custom82.css?v=82","custom82.js?v=104",
  "members81.js?v=90","members81.css?v=111","puzzle/member.js?v=121",
  "mentor80.js?v=99","history80.js?v=99","coach80.css?v=80","assets/flags80.svg","assets/flags-LICENSE.txt",
  "library-data.js?v=76", "move-coach.js?v=75",
  "live-input.js?v=117", "live-stream.js?v=73", "activity.js?v=110",
  "hub.js?v=104","profile68.js?v=104","ui68.js?v=104","lessons68.js?v=104",
  "discord-admin.js?v=99","daily.js?v=121","posters.js?v=91","comeback.js?v=67",
  "realms.js?v=82", "gallery.js?v=99", "players.js?v=104", "campaign-clock.js",
  ...["palace","kingdom","badges","guardian","podium"].map(k=>"assets/kingdom/"+k+".webp"),
  "contact.js?v=117", "study.js?v=104", "books.js?v=65", "entry.js?v=99","boards.js?v=104","community.js?v=113","table.js?v=66","scan.js?v=66","desk.js?v=66","training.js?v=94",
  "puzzle/","puzzle/guest90.js?v=93","puzzle/puzzle.css?v=94","puzzle/puzzle.js?v=121","puzzle/bank.js?v=65",
  "index.html", "clocks.js?v=94", "mate.js?v=88", "premove.js?v=94", "rush.js?v=121", "LICENSES.md", "sound.js?v=117",
  "academy.css?v=94", "home.css?v=91", "views.css?v=94", "lobby.css?v=80", "lobby.js?v=99",
  "dashboard.js?v=121", "games78.js?v=104", "assets/knight-study.svg",
  "app.webmanifest?v=60", "profile-storage.js?v=109", "cinematic.js","assets/royal-palace.svg",
  "assets/Glossy%20Black%20and%20Gold%20Chess%20Set.png",
  ..."academy account appearance arena catalog coach config courses navigation online openings pieces repertoire review"
    .split(" ")
    .map(x => x==="repertoire"?"repertoire.js":x + ".js?v=" + ({
      account:99, online:104, openings:117, academy:99, navigation:115,
      arena:99, review:104, courses:83, pieces:93, appearance:120,
      coach:97, config:"warm1", catalog:76,
    })[x]),
  ..."64.png 180.png 192.png 512.png chess.mjs stockfish.js problems.json a.tsv b.tsv c.tsv d.tsv e.tsv"
    .split(" ")
    .map((x) => "assets/" + x),
];
const urls = new Set(
  files.map((x) => new URL(x, self.registration.scope).href),
);
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          [...urls].map((url) => new Request(url, {
            // The browser can reuse versioned scripts fetched by the page.
            cache: !/(?:account|online|gallery|arena|training|rush|academy|custom82|player113)\.js$/.test(new URL(url).pathname) && new URL(url).searchParams.has("v") ? "default" : "reload",
          })),
        ).then(() => self.skipWaiting()),
      ),
  ),
);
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
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.mode === "navigate" && event.request.method === "GET") {
    for (const path of ["./","index.html","puzzle/","puzzle/index.html"]) {
      if(new URL(path,self.registration.scope).href!==url.origin+url.pathname)continue;
      event.respondWith(documentOrShell(event.request,path.startsWith("puzzle/")?"puzzle/":"index.html"));
      return;
    }
  }
  if (event.request.method === "GET" && urls.has(event.request.url))
    event.respondWith(
      caches
        .open(cacheName)
        .then(
          async (c) => (await c.match(event.request)) || fetch(event.request),
        ),
    );
});
