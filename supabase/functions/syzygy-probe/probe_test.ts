import { createProbe } from "./probe.ts";
const assert = {
  equal(a: unknown, b: unknown) {
    if (a !== b) throw Error(`Expected ${b}, received ${a}`);
  },
};

const fen = "1K6/1P2k3/7p/8/8/8/r7/3R4 w - - 0 1";
const req = (f = fen, method = "GET") =>
  new Request("https://example.org/?fen=" + encodeURIComponent(f), { method });
const win = {
  category: "win",
  dtz: 5,
  moves: [{ uci: "d1h1", category: "loss", dtz: -4 }],
};

Deno.test("CORS and invalid or terminal roots never call the upstream", async () => {
  const api = createProbe({
    request: () => {
      throw Error("Unexpected request");
    },
  });
  const preflight = await api(req(fen, "OPTIONS"));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal((await api(req(fen, "POST"))).status, 405);
  for (
    const bad of [
      "invalid",
      fen.replace("7p", "6pp"),
      fen.replace("- -", "K -"),
      fen.replace("0 1", "100 51"),
      "8/8/8/8/8/8/8/3kK3 w - - 0 1",
    ]
  ) {
    assert.equal((await api(req(bad))).status, 400);
  }
  assert.equal((await api(req("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1"))).status, 422);
});

Deno.test("deduplicate probes and reuse Postgres across isolates, retaining the clock", async () => {
  const rows = new Map();
  let calls = 0;
  const request: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    if (url.hostname === "tablebase.lichess.ovh") {
      assert.equal(headers.get("apikey"), null);
      calls++;
      return Response.json(win);
    }
    assert.equal(url.hostname, "example.supabase.co");
    assert.equal(headers.get("apikey"), "test-key");
    if (init?.method === "POST") {
      const row = JSON.parse(String(init.body));
      rows.set(row.fen, row);
      return new Response(null, { status: 201 });
    }
    const row = rows.get(url.searchParams.get("fen")!.slice(3));
    return Response.json(row ? [row] : []);
  };
  const config = {
    project: "https://example.supabase.co",
    key: "test-key",
    request,
  };
  const api = createProbe(config);
  const [a, b] = await Promise.all([api(req()), api(req())]);
  assert.equal(calls, 1);
  assert.equal(a.headers.get("cache-control"), "public, max-age=31536000");
  assert.equal((await b.json()).fen, fen);
  assert.equal((await api(req())).headers.get("X-Syzygy-Cache"), "memory");
  const next = createProbe(config);
  const hit = await next(req(fen.replace("0 1", "0 29")));
  assert.equal(hit.headers.get("X-Syzygy-Cache"), "postgres");
  assert.equal((await hit.json()).moves[0].uci, "d1h1");
  await next(req(fen.replace("0 1", "1 29")));
  assert.equal(calls, 2);
});

Deno.test("invalid moves and upstream failures are never cached", async () => {
  let calls = 0;
  const api = createProbe({
    request: async () => {
      calls++;
      if (calls === 1) return new Response(null, { status: 429 });
      if (calls === 2) return Response.json({ ...win, dtz: null });
      if (calls === 3) {
        return Response.json({
          ...win,
          moves: [{ uci: "a1a8", category: "loss", dtz: -4 }],
        });
      }
      return Response.json(win);
    },
  });
  for (let i = 0; i < 3; i++) {
    const r = await api(req());
    assert.equal(r.status, 503);
    assert.equal(r.headers.get("cache-control"), "no-store");
  }
  assert.equal((await api(req())).status, 200);
});
