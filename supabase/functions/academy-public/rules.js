// Shared by the Deno endpoint and the integration suite. Forward only allowlisted input.
export async function command(Chess, rpc, actor, input) {
  const { op, id, version, move, seconds, inc, rated, name, period } = input;
  if (
    ![
      "profile",
      "leaders",
      "lobby",
      "queue",
      "friend",
      "join",
      "rematch",
      "read",
      "move",
      "resign",
      "cancel",
      "offer",
      "accept",
      "decline",
    ].includes(op)
  )
    throw Error("Unknown action");
  if (
    (op === "profile" || (op === "queue" && rated !== false)) &&
    actor.startsWith("g:")
  )
    throw Error("Sign in to match");
  const args = {};
  if (op === "profile") args.name = String(name || "").trim();
  if (op === "leaders") args.period = period;
  if (["friend", "queue"].includes(op)) {
    if (
      !Number.isSafeInteger(seconds) ||
      !Number.isSafeInteger(inc) ||
      !(
        (seconds >= 30 &&
          seconds <= 10800 &&
          seconds % 30 === 0 &&
          inc >= 0 &&
          inc <= 60) ||
        (inc === 0 && [1, 2, 3, 5, 7, 10, 14].includes(seconds / 86400))
      )
    )
      throw Error("Unknown time control");
    if (seconds >= 86400 && actor.startsWith("g:"))
      throw Error("Sign in to match");
    Object.assign(args, {
      seconds,
      inc,
      rated: op === "queue" && rated === true,
    });
  } else if (!["profile", "leaders", "lobby"].includes(op)) {
    if (
      typeof id !== "string" ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)
    )
      throw Error("Invalid game code");
    args.id = id;
    if (!["read", "cancel", "join", "rematch"].includes(op)) {
      if (!Number.isSafeInteger(version)) throw Error("Stale game");
      args.version = version;
    }
  }
  if (op === "move") {
    if (typeof move !== "string" || !/^([a-h][1-8]){2}[qrbn]?$/.test(move))
      throw Error("Invalid move");
    const game = await rpc(actor, "read", { id });
    if (game.result) return game;
    if (game.waiting || game.version !== version) throw Error("Stale game");
    const board = new Chess();
    for (const u of game.moves) board.move(u);
    if (board.turn() !== game.side) throw Error("Wait for your turn");
    const legal = board
      .moves({ verbose: true, square: move.slice(0, 2) })
      .find((m) => m.lan === move);
    if (!legal) throw Error("Invalid move");
    board.move(legal);
    args.move = move;
    if (board.isCheckmate()) {
      args.outcome = game.side === "w" ? "1-0" : "0-1";
      args.reason = "Checkmate";
    } else if (board.isDraw()) {
      args.outcome = "1/2-1/2";
      args.reason = board.isStalemate()
        ? "Stalemate"
        : board.isThreefoldRepetition()
          ? "Threefold repetition"
          : board.isInsufficientMaterial()
            ? "Insufficient material"
            : "Fifty moves";
    }
  }
  return rpc(actor, op, args);
}

// The caller is the authenticated Edge handler. Discard client identities,
// results, position snapshots, deadlines and all other undocumented fields.
export async function academyEvent(Chess, call, actor, input) {
  const { op, task, id = null, seq = null, move, side, nonce } = input;
  const uuid = (value) =>
    typeof value === "string" &&
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
  const uci = (m) =>
    typeof m === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m);
  const require = (ok, msg = "Action unavailable") => {
    if (!ok) throw Error(msg);
  };
  const clean = (v, min, max) => {
    require(typeof v === "string", "Invalid message");
    const text = v.replace(/[\x00-\x1f\x7f]/g, " ").trim();
    require(text.length >= min && text.length <= max, "Invalid message");
    return text;
  };
  const guest = actor.startsWith("g:");
  if (op === "exhibition") {
    require(
      ["read", "summary", "start", "vote", "reply", "resign"].includes(task),
    );
    const rpc = (kind, payload = {}) =>
      call("academy_exhibition", {
        actor,
        task: kind,
        target: id,
        expected: seq,
        payload,
      });
    require(id === null || uuid(id));
    require(
      seq === null ||
        (Number.isSafeInteger(seq) && seq >= 0 && seq < 2147483647),
    );
    if (task === "summary" || task === "read") return rpc(task);
    require(!guest, "Verify your email");
    if (task === "start") {
      require(side === "w" || side === "b");
      return rpc("start", { side });
    }
    require(uuid(id) && seq !== null);
    if (task === "resign") return rpc("resign");
    require(uci(move), "Invalid move");
    const current = await rpc("position");
    if (current.stale) throw Error("Stale game");
    require(current.host === (task === "reply"), "Wait for your turn");
    const g = new Chess();
    for (const m of current.moves) g.move(m);
    const played = g
      .moves({ square: move.slice(0, 2), verbose: true })
      .find((m) => m.lan === move);
    require(played && !g.isGameOver(), "Invalid move");
    g.move(played);
    const args = { uci: move, san: played.san };
    if (task === "reply" && input.note) args.note = clean(input.note, 0, 220);
    if (g.isCheckmate()) {
      args.outcome = g.turn() === "b" ? "1-0" : "0-1";
      args.reason = "Checkmate";
    } else if (g.isDraw() || current.moves.length >= 599) {
      args.outcome = "1/2-1/2";
      args.reason = g.isStalemate()
        ? "Stalemate"
        : g.isThreefoldRepetition()
          ? "Threefold repetition"
          : g.isInsufficientMaterial()
            ? "Insufficient material"
            : g.isDrawByFiftyMoves()
              ? "Fifty moves"
              : "Move limit";
    }
    return rpc(task, args);
  }
  require(op === "events");
  const args = {};
  if (
    !["boss", "season", "library", "lesson", "road", "rivalries"].includes(task)
  )
    require(!guest, "Verify your email");
  if (["library", "mine", "moderate", "rivalries"].includes(task)) {
    const offset = input.offset ?? 0;
    require(Number.isInteger(offset) && offset >= 0 && offset <= 10000);
    args.offset = offset;
  } else if (
    [
      "lesson",
      "approve",
      "decline",
      "remove",
      "withdraw",
      "report_lesson",
    ].includes(task)
  ) {
    require(uuid(id));
    args.id = id;
    if (task === "report_lesson") {
      require(uuid(nonce));
      args.nonce = nonce;
      args.body = clean(input.body, 5, 500);
    }
  } else if (task === "submit") {
    const { line, start } = input;
    require(
      uuid(nonce) &&
        Array.isArray(line) &&
        line.length > 0 &&
        line.length <= 60 &&
        line.every(uci),
    );
    require(Number.isInteger(start) && start >= 0 && start < line.length);
    const g = new Chess();
    try {
      for (const m of line) {
        if (g.isGameOver()) throw Error();
        g.move(m);
      }
    } catch {
      throw Error("Invalid move");
    }
    Object.assign(args, {
      title: clean(input.title, 3, 64),
      prompt: clean(input.prompt, 8, 350),
      explanation: clean(input.explanation, 8, 700),
      nonce,
      line,
      start,
    });
  } else require(["season", "boss", "road"].includes(task));
  return call("academy_events", { actor, task, payload: args });
}
