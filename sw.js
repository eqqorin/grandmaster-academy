const prefix = "gm-academy:" + self.registration.scope + ":";
const cacheName = prefix + "82";
const files = [
  "custom82.css?v=82","custom82.js?v=82",
  "members81.js?v=81","members81.css?v=81","puzzle/member.js?v=82",
  "mentor80.js?v=81","history80.js?v=81","coach80.css?v=80","assets/flags80.svg","assets/flags-LICENSE.txt",
  "library-data.js?v=76", "move-coach.js?v=75",
  "live-input.js?v=75", "live-stream.js?v=73", "activity.js?v=82",
  "hub.js?v=82","match.js?v=82","practice.js?v=82","profile68.js?v=82","ui68.js?v=82","lessons68.js?v=82",
  "discord-admin.js?v=81","daily.js?v=82","posters.js?v=67","comeback.js?v=67",
  "realms.js?v=82", "gallery.js?v=81", "players.js?v=82", "campaign-clock.js", "sprint.js?v=82",
  ...["palace","kingdom","badges","guardian","podium"].map(k=>"assets/kingdom/"+k+".webp"),
  "contact.js?v=65", "study.js?v=82", "books.js?v=65", "entry.js?v=81","boards.js?v=82","community.js?v=82","table.js?v=66","scan.js?v=66","desk.js?v=66","training.js?v=80",
  "puzzle/","puzzle/puzzle.css?v=82","puzzle/puzzle.js?v=82","puzzle/bank.js?v=65",
  "index.html", "clocks.js?v=79", "mate.js?v=78", "premove.js?v=74", "rush.js?v=81", "LICENSES.md", "sound.js?v=81",
  "academy.css?v=layout77", "home.css?v=81", "views.css?v=81", "lobby.css?v=80", "lobby.js?v=82",
  "dashboard.js?v=82", "games78.js?v=82", "assets/knight-study.svg",
  "app.webmanifest?v=60", "profile-storage.js?v=81", "cinematic.js","assets/royal-palace.svg",
  "assets/Glossy%20Black%20and%20Gold%20Chess%20Set.png",
  ..."academy account appearance arena catalog coach config courses navigation online openings pieces repertoire review"
    .split(" ")
    .map(
      (x) =>
        x +
        ".js" +
        (["navigation","online"].includes(x) ? "?v=82" : x === "account" ? "?v=81" : ["pieces","academy","appearance","coach"].includes(x) ? "?v=80" : [
          "arena",
          "config",
          "openings",
          "review",
        ].includes(x)
          ? (x === "arena" ? "?v=78" : x === "review" ? "?v=76" : x === "openings" ? "?v=78" : "?v=warm1")
          : x === "catalog" ? "?v=76" : ""),
    ),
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
            cache: new URL(url).searchParams.has("v") ? "default" : "reload",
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
