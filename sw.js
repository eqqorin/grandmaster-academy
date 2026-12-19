const prefix = "gm-academy:" + self.registration.scope + ":";
const cacheName = prefix + "41g";
const files = [
  "./",
  "./?play=guest",
  "realms.js?v=36",
  ...["palace","kingdom","badges","guardian","podium"].map(k=>"assets/kingdom/"+k+".webp"),
  "index.html",
  "academy.css?v=kingdom41f",
  "app.webmanifest", "profile-storage.js", "cinematic.js","assets/royal-palace.svg",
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
          ? (x === "account" ? "?v=cloud10" : x === "online" ? "?v=perf41b" : x === "openings" ? "?v=legacy3" : "?v=warm1")
          : (x === "academy" ? "?v=adaptive41g" : x === "appearance" ? "?v=royal17" : x === "navigation" ? "?v=learn41e" : "")),
    ),
  ..."192.png 512.png crest.svg chess.mjs stockfish.js problems.json a.tsv b.tsv c.tsv d.tsv e.tsv"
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
  if (event.request.method === "GET" && urls.has(event.request.url))
    event.respondWith(
      caches
        .open(cacheName)
        .then(
          async (c) => (await c.match(event.request)) || fetch(event.request),
        ),
    );
});
