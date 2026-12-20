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
      !Number.isSafeInteger(seconds) || !Number.isSafeInteger(inc) ||
      !((seconds >= 30 && seconds <= 10800 && seconds % 30 === 0 && inc >= 0 && inc <= 60) ||
        (inc === 0 && [1,2,3,5,7,10,14].includes(seconds/86400)))
    )
      throw Error("Unknown time control");
    if(seconds>=86400 && actor.startsWith("g:")) throw Error("Sign in to match");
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
