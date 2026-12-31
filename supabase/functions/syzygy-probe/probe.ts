import { Chess, type Square } from "npm:chess.js@1.4.0";

type Move = { uci: string; category: string; dtz: number | null };
type Answer = { fen: string; category: string; dtz: number; moves: Move[] };
type Config = { project?: string; key?: string; request?: typeof fetch };
const year = 31536000;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers":
    "apikey, authorization, x-client-info, content-type",
  "Access-Control-Expose-Headers": "X-Syzygy-Cache",
  "Cross-Origin-Resource-Policy": "cross-origin",
};
const categories = new Set([
  "win",
  "loss",
  "draw",
  "cursed-win",
  "blessed-loss",
]);
function error(status: number, message: string) {
  return Response.json({ error: message }, {
    status,
    headers: { ...cors, "Cache-Control": "no-store" },
  });
}

function position(input: string) {
  if (input.length > 110) throw Error();
  const fields = input.trim().split(/\s+/);
  if (fields.length === 4) fields.push("0", "1");
  const [board, turn, rights, ep, half, full] = fields;
  if (
    fields.length !== 6 || rights !== "-" || !/^\d{1,2}$/.test(half) ||
    !/^[1-9]\d{0,9}$/.test(full) || !/^[prnbqkPRNBQK1-8/]+$/.test(board) ||
    board.replace(/[/1-8]/g, "").length > 6
  ) throw Error();
  const game = new Chess([board, turn, rights, ep, Number(half), 1].join(" "));
  const other = game.turn() === "w" ? "b" : "w";
  if (
    game.isAttacked(game.findPiece({ type: "k", color: other })[0], game.turn())
  ) throw Error();
  if (ep !== "-") {
    const pawn = game.get((ep[0] + (turn === "w" ? "5" : "4")) as Square);
    if (
      Number(half) !== 0 || pawn?.color !== other || pawn.type !== "p" ||
      game.get(ep as Square)
    ) throw Error();
  }
  // Fullmove has no impact. Keep turn, legal EP and the fifty-move clock.
  return game;
}

function decode(raw: unknown, game: Chess): Answer {
  const value = raw as Answer;
  if (
    !categories.has(value?.category) || !Number.isSafeInteger(value.dtz) ||
    !Array.isArray(value.moves) || !value.moves.length ||
    value.moves.length > 128
  ) throw Error();
  const legal = new Set(game.moves({ verbose: true }).map((m) => m.lan));
  const moves = value.moves.map(({ uci, category, dtz }) => {
    if (
      !legal.delete(uci) || typeof category !== "string" ||
      category.length > 20 ||
      !(dtz === null || Number.isSafeInteger(dtz))
    ) throw Error();
    return { uci, category, dtz };
  });
  const outcome = (category: string) =>
    category === "win" ? 1 : category === "loss" ? -1 : 0;
  const side = outcome(value.category);
  if (
    !categories.has(moves[0].category) ||
    outcome(moves[0].category) !== -side ||
    (side !== 0 && Math.sign(value.dtz) !== side) ||
    (value.category === "draw" && value.dtz !== 0)
  ) throw Error();
  return { fen: game.fen(), category: value.category, dtz: value.dtz, moves };
}

export function createProbe({ project, key, request = fetch }: Config = {}) {
  const db = project && key ? project + "/rest/v1/syzygy_probe_cache" : "";
  const headers = new Headers({
    apikey: key || "",
    "Content-Type": "application/json",
  });
  if (key?.startsWith("eyJ")) headers.set("Authorization", "Bearer " + key);
  const inflight = new Map<string, Promise<[Answer, string]>>();
  const recent = new Map<string, { data: Answer; expires: number }>();

  async function lookup(game: Chess): Promise<[Answer, string]> {
    const fen = game.fen();
    if (db) {
      try {
        const params = new URLSearchParams({
          select: "payload",
          fen: "eq." + fen,
          expires_at: "gt." + new Date().toISOString(),
          limit: "1",
        });
        const hit = await request(db + "?" + params, {
          headers,
          signal: AbortSignal.timeout(350),
        });
        if (hit.ok) {
          const row = (await hit.json())[0];
          if (row?.payload?.fen === fen) {
            return [decode(row.payload, game), "postgres"];
          }
        } else await hit.body?.cancel();
      } catch { /* Database downtime must not prevent a valid probe. */ }
    }
    const url = new URL("https://tablebase.lichess.ovh/standard");
    url.searchParams.set("fen", fen);
    const upstream = await request(url, {
      signal: AbortSignal.timeout(2400),
      redirect: "error",
      headers: {
        Accept: "application/json",
        "User-Agent": "GM Academy (gmacademy.app)",
      },
    });
    if (!upstream.ok) {
      await upstream.body?.cancel();
      throw Error("No tablebase result");
    }
    const data = decode(await upstream.json(), game);
    if (db) {
      const write = async () => {
        const h = new Headers(headers);
        h.set("Prefer", "resolution=merge-duplicates,return=minimal");
        const r = await request(db + "?on_conflict=fen", {
          method: "POST",
          headers: h,
          signal: AbortSignal.timeout(1000),
          body: JSON.stringify({
            fen,
            payload: data,
            expires_at: new Date(Date.now() + year * 1000).toISOString(),
          }),
        });
        await r.body?.cancel();
        if (!r.ok) throw Error("Cache write failed");
      };
      const save = write().catch(() =>
        console.warn("Syzygy cache write unavailable")
      );
      const runtime =
        (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<void>): void } })
          .EdgeRuntime;
      if (runtime) runtime.waitUntil(save);
      else await save;
    }
    return [data, "upstream"];
  }

  return async (req: Request) => {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (req.method !== "GET") return error(405, "Use GET");
    let game: Chess;
    try {
      game = position(new URL(req.url).searchParams.get("fen") || "");
    } catch {
      return error(
        400,
        "Expected a legal two-to-six-piece FEN without castling rights",
      );
    }
    if (game.isGameOver()) return error(422, "Game already over");
    const fen = game.fen();
    const cached = recent.get(fen);
    try {
      let entry: [Answer, string];
      if (cached && cached.expires > Date.now()) {
        entry = [cached.data, "memory"];
      } else {
        if (!inflight.has(fen)) {
          if (inflight.size >= 8) return error(429, "Probe busy");
          inflight.set(fen, lookup(game).finally(() => inflight.delete(fen)));
        }
        entry = await inflight.get(fen)!;
        if (recent.size >= 256) recent.delete(recent.keys().next().value!);
        recent.set(fen, { data: entry[0], expires: Date.now() + year * 1000 });
      }
      return Response.json(entry[0], {
        headers: {
          ...cors,
          "Cache-Control": "public, max-age=31536000",
          "X-Syzygy-Cache": entry[1],
        },
      });
    } catch {
      return error(503, "No reliable tablebase result");
    }
  };
}
