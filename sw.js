const prefix = "gm-academy:" + self.registration.scope + ":";
const cacheName = prefix + "65";
const files = [
  "discord-admin.js?v=1",
  "realms.js?v=44", "gallery.js?v=64", "players.js?v=64", "campaign-clock.js", "sprint.js?v=64",
  ...["palace","kingdom","badges","guardian","podium"].map(k=>"assets/kingdom/"+k+".webp"),
  "contact.js?v=65", "study.js?v=65", "books.js?v=65", "entry.js?v=65",
  "puzzle/","puzzle/puzzle.css?v=65","puzzle/puzzle.js?v=65","puzzle/bank.js?v=65",
  "index.html", "clocks.js?v=65", "mate.js?v=61", "premove.js?v=61", "rush.js?v=64", "LICENSES.md", "sound.js?v=sound52",
  "academy.css?v=layout65",
  "app.webmanifest?v=60", "profile-storage.js", "cinematic.js","assets/royal-palace.svg",
  "assets/Glossy%20Black%20and%20Gold%20Chess%20Set.png",
  ..."academy account appearance arena catalog coach config courses navigation online openings pieces repertoire review"
    .split(" ")
    .map(
      (x) =>
        x +
        ".js" +
        ([
          "account",
          "arena",
          "config",
          "online",
          "openings",
          "review",
        ].includes(x)
          ? (x === "arena" ? "?v=61" : x === "account" ? "?v=cloud61" : x === "online" ? "?v=65" : x === "openings" ? "?v=62" : "?v=warm1")
          : (x === "academy" ? "?v=rush57" : x === "appearance" ? "?v=visual47" : x === "navigation" ? "?v=nav65" : x === "pieces" ? "?v=classic48" : "")),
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
          [...urls].map((url) => new Request(url, { cache: "reload" })),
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
self.addEventListener("fetch", (event) => {
  // Prefer the deployed HTML when online; retain the installed shell offline.
  const url = new URL(event.request.url);
  if (event.request.mode === "navigate" && event.request.method === "GET" &&
      ["puzzle/", "puzzle/index.html"].some(path => new URL(path,self.registration.scope).href === url.origin + url.pathname)) {
    event.respondWith(fetch(event.request, {cache:"no-store"}).then(r=>{
      if (!r.ok) throw Error("Puzzle page unavailable");
      return r;
    }).catch(async()=> (await caches.open(cacheName)).match(new URL("puzzle/",self.registration.scope).href).then(r=>r || Response.error())));
    return;
  }
  if (event.request.mode === "navigate" && event.request.method === "GET" &&
      ["./", "index.html"].some(path => new URL(path, self.registration.scope).href === url.origin + url.pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request, {cache: "no-store"});
        if (response.ok) return response;
      } catch {}
      return (await caches.open(cacheName)).match(new URL("index.html", self.registration.scope).href)
        .then(response => response || Response.error());
    })());
    return;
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
