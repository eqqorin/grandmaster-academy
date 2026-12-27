// Shared by the Edge handler and the disposable integration test.
const legacy = [
  "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
  "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
  "7k/8/5K2/8/8/8/8/6Q1 w - - 0 1",
  "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2",
  "7k/6pp/8/8/8/3B4/8/4R1K1 w - - 0 1",
  "k7/8/2K5/8/8/8/8/1Q6 w - - 0 1",
  "r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1",
];

const validID = (id) =>
  typeof id === "string" &&
  /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const digest = async (data) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");

export function quickHandler({ Chess, puzzles, rpc, member, origin }) {
  const headers = {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "apikey, authorization, content-type",
    "cache-control": "no-store",
    vary: "Origin",
  };
  const reply = (v, status = 200) => Response.json(v, { headers, status });
  return async (req) => {
    if (req.headers.get("origin") !== origin)
      return reply({ error: "Origin required" }, 403);
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (
      req.method !== "POST" ||
      !req.headers.get("content-type")?.startsWith("application/json")
    )
      return reply({}, 405);
    try {
      if (Number(req.headers.get("content-length")) > 1300)
        return reply({}, 413);
      const reader = req.body?.getReader();
      if (!reader) return reply({}, 400);
      let raw = "";
      const decoder = new TextDecoder();
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        raw += decoder.decode(part.value, { stream: true });
        if (raw.length > 1300) {
          await reader.cancel();
          return reply({}, 413);
        }
      }
      const input = JSON.parse(raw);
      const { op, proof, account, game, move, ply, clock, current, initial } =
        input;
      if (
        ![
          "session",
          "sync",
          "seek",
          "cancel",
          "move",
          "resign",
          "solve",
          "claim",
          "library",
        ].includes(op)
      )
        return reply({}, 400);
      const args = {};
      if (op === "claim" || op === "library") {
        if (
          !validID(account) ||
          !(await member(req.headers.get("authorization"), account))
        )
          return reply({}, 403);
        args.account = account;
        if (op === "claim") {
          if (!validID(input.guest) || input.age13 !== true)
            return reply({}, 403);
          args.guest = input.guest;
        } else {
          args.offset =
            Number.isSafeInteger(input.offset) &&
            input.offset >= 0 &&
            input.offset <= 1000000
              ? input.offset
              : 0;
          return reply(await rpc("library", null, args));
        }
      }
      if (typeof proof !== "string" || !/^[a-f0-9]{64}$/.test(proof))
        return reply({}, 401);
      const hash = await digest(proof);
      if (op === "session") {
        const addr =
          req.headers.get("cf-connecting-ip") ||
          req.headers.get("x-real-ip") ||
          req.headers.get("x-forwarded-for")?.split(",")[0] ||
          "unknown";
        args.slot = await digest(
          "admit-" + Math.floor(Date.now() / 60000) + "-" + addr,
        );
      }
      if (validID(current)) args.current = current;
      if (op === "sync" && initial === true) args.initial = true;
      if (op === "seek") {
        if (!["10+0", "15+10", "5+3"].includes(clock)) return reply({}, 400);
        args.clock = clock;
      }
      if (op === "move" || op === "resign") {
        if (!validID(game)) return reply({}, 400);
        args.game = game;
        args.current = game;
      }
      if (op === "move" || op === "solve") {
        if (typeof move !== "string" || !/^([a-h][1-8]){2}[qrbn]?$/.test(move))
          return reply({}, 400);
        const place = (b, u) =>
          b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
        if (op === "solve") {
          const day = Math.floor(Date.now() / 86400000);
          if (day !== input.day) return reply({}, 409);
          // Unversioned clients still have the seven original positions cached.
          const set = input.rotation === undefined ? legacy : puzzles;
          if (input.rotation !== undefined && input.rotation !== 339)
            return reply({}, 400);
          const b = new Chess(set[day % set.length]);
          try {
            place(b, move);
          } catch {
            return reply({}, 400);
          }
          if (!b.isCheckmate()) return reply({}, 400);
        } else {
          const before = await rpc("inspect", hash, { current: game });
          if (before.limited) return reply({}, 429);
          if (before.expired) return reply({}, 410);
          const s = before.state,
            g = s?.game;
          if (
            !g ||
            g.id !== game ||
            g.result ||
            !Number.isInteger(ply) ||
            g.moves.length !== ply
          )
            return reply(
              await rpc("sync", hash, { current: game, initial: true }),
            );
          const b = new Chess();
          for (const u of g.moves) place(b, u);
          if (b.turn() !== s.side) return reply({}, 409);
          try {
            place(b, move);
          } catch {
            return reply({}, 400);
          }
          args.move = move;
          args.ply = ply;
          const men = b.board().flat().filter(Boolean);
          args.bare =
            ["w", "b"].find(
              (c) => men.filter((p) => p.color === c).length === 1,
            ) || null;
          if (b.isCheckmate()) {
            args.result = s.side;
            args.reason = "Checkmate";
          } else if (b.isDraw()) {
            args.result = "draw";
            args.reason = b.isStalemate()
              ? "Stalemate"
              : b.isThreefoldRepetition()
                ? "Repetition"
                : b.isInsufficientMaterial()
                  ? "Insufficient material"
                  : "50-move rule";
          }
        }
      }
      const result = await rpc(op, hash, args);
      if (result.limited) return reply({}, 429);
      if (result.expired) return reply({}, 410);
      if (op === "claim" && !result.claimed) return reply({}, 409);
      return reply(result);
    } catch {
      return reply({ error: "Quick Play is temporarily unavailable." }, 503);
    }
  };
}
