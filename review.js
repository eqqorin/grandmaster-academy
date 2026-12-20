(() => {
  const E = (id) => document.getElementById(id);
  const status = (s) => (E("reviewStatus").textContent = s);
  const symbols = { Blunder: "??", Mistake: "?", Inaccuracy: "?!" };
  const filters = [...E("reviewSummary").querySelectorAll("button")];
  const list = E("reviewRows"),
    input = E("reviewPGN"),
    stage = E("stage70");
  let worker,
    run = 0,
    rows = [],
    ChessRules,
    chosen = -1,
    mode = "played",
    filter = "All",
    flipped = false,
    touched = false,
    headers = {},
    analyzed = null,
    cancelWait;
  function add(root, tag, text, cls) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    root.append(node);
    return node;
  }
  function setup(open) {
    E("reviewSetup").hidden = !open;
    E("edit70").setAttribute("aria-expanded", String(open));
    E("edit70").textContent = open ? "Hide PGN" : "Edit PGN";
  }
  function stop() {
    run++;
    cancelWait?.();
    cancelWait = null;
    worker?.terminate();
    worker = null;
    E("depth").disabled = input.disabled = E("reviewStart").disabled = false;
    E("reviewStop").hidden = E("reviewStop").disabled = true;
    E("edit70").hidden = !rows.length;
    setup(!rows.length);
  }
  function reset() {
    rows = [];
    chosen = -1;
    touched = false;
    filter = "All";
    mode = "played";
    flipped = E("trainingSide").value === "b";
    E("reviewWorkspace").hidden = E("trainSummary").hidden = true;
    E("line70").open = false;
    E("reviewBoard").replaceChildren();
    list.replaceChildren();
    status("");
    stop();
  }
  function interrupt() {
    if (E("reviewStop").disabled) return;
    stop();
    status(
      rows.length
        ? "Review stopped. Select any analyzed move."
        : "Review stopped.",
    );
  }
  window.addEventListener("liveStart", interrupt);
  E("reviewStop").onclick = interrupt;
  E("edit70").onclick = () => {
    setup(E("reviewSetup").hidden);
    if (!E("reviewSetup").hidden) input.focus();
  };
  E("reviewCurrent").onclick = () => {
    E("pgnout").click();
    input.value = E("pgnbox").value;
    E("trainingSide").value = E("aside").value;
    page("gameReview");
  };
  window.addEventListener("visit", ({ detail }) => {
    if (detail === "gameReview" && analyzed !== input.value) reset();
  });
  input.addEventListener("input", () => {
    if (input.value !== analyzed && rows.length) reset();
  });
  const scoreText = (score, mate) => {
    if (mate != null) return (mate > 0 ? "+" : "−") + "M" + Math.abs(mate);
    return (score > 0 ? "+" : "") + score.toFixed(2).replace("-", "−");
  };
  function player(id, color) {
    const root = E(id),
      side = color === "w" ? "White" : "Black";
    root.replaceChildren();
    const piece = add(root, "span", "", "side70");
    piece.dataset.side = color;
    piece.setAttribute("aria-hidden", "true");
    const name = headers[side];
    add(root, "strong", name && name !== "?" ? name : side);
    const rating = headers[side + "Elo"];
    if (/^\d{1,5}$/.test(rating)) add(root, "span", rating);
    if (["1-0", "0-1", "1/2-1/2"].includes(headers.Result))
      add(
        root,
        "b",
        headers.Result === "1/2-1/2"
          ? "½"
          : headers.Result[color === "w" ? 0 : 2],
      );
  }
  function drawArrow(m) {
    const arrow = E("arrow70");
    arrow.style.display = m ? "block" : "none";
    if (!m) return;
    function center(s) {
      const x = s.charCodeAt(0) - 97,
        y = 8 - Number(s[1]);
      return [flipped ? 7 - x : x, flipped ? 7 - y : y].map(
        (n) => n * 100 + 50,
      );
    }
    const [x, y] = center(m.from),
      [a, b] = center(m.to);
    // Put the badge on the side away from the arrow, including after a flip.
    const marker = E("reviewBoard").querySelector(".mark70");
    if (marker && x > a) marker.classList.add("left70");
    const length = Math.hypot(a - x, b - y) - 33;
    const path = arrow.firstElementChild;
    path.setAttribute(
      "d",
      `M 9 -7 H ${length - 27} V -20 L ${length} 0 L ${length - 27} 20 V 7 H 9 Z`,
    );
    path.setAttribute(
      "transform",
      `translate(${x} ${y}) rotate(${(Math.atan2(b - y, a - x) * 180) / Math.PI})`,
    );
  }
  function board(r) {
    const g = new ChessRules(r.fen),
      best = mode === "best",
      before = mode === "before";
    const m = before ? null : g.move(best ? r.bestU : r.played);
    const mark = best ? "✓" : symbols[r.label] || "";
    const surface = E("reviewBoard");
    surface.replaceChildren();
    stage.dataset.grade = best ? "Best" : r.label;
    player("top70", flipped ? "w" : "b");
    player("bottom70", flipped ? "b" : "w");
    for (let i = 0; i < 64; i++) {
      const j = flipped ? 63 - i : i,
        sq = "abcdefgh"[j % 8] + (8 - (j >> 3)),
        p = g.get(sq);
      const d = add(
        surface,
        "div",
        p ? glyph[p.color === "w" ? p.type.toUpperCase() : p.type] : "",
        "sq " +
          (((j >> 3) + (j % 8)) % 2 ? "dark" : "light") +
          (p?.color === "w" ? " white" : " black"),
      );
      d.dataset.square = sq;
      if (p) d.dataset.piece = p.color + p.type;
      d.setAttribute(
        "aria-label",
        sq +
          " " +
          (p
            ? (p.color === "w" ? "White " : "Black ") +
              openingPieceNames[p.type]
            : "empty"),
      );
      if (sq === m?.from || sq === m?.to) d.classList.add("move70");
      if (i >= 56 || i % 8 === 0) add(d, "span", sq, "coord");
      if (sq === m?.to && mark) add(d, "span", mark, "mark70");
    }
    drawArrow(m);
    const value = best || before ? r.before : r.after;
    const evaluation = before ? r.beforeText : best ? r.bestText : r.afterText;
    const meter = E("meter70");
    const white = 50 + 47 * Math.tanh(value / 4);
    meter.firstElementChild.style.height =
      (flipped ? 100 - white : white) + "%";
    meter.dataset.flip = String(flipped);
    meter.setAttribute("aria-label", "White evaluation " + evaluation);
    meter.lastElementChild.textContent = evaluation;
    meter.lastElementChild.classList.toggle(
      "top70",
      flipped ? value >= 0 : value < 0,
    );
    meter.lastElementChild.classList.toggle("white70", value >= 0);
    E("score70").textContent = evaluation;
    E("reviewPosition").textContent =
      r.number +
      " " +
      (before
        ? "Before " + r.san
        : best
          ? r.best + " · Engine move"
          : r.san + (symbols[r.label] || "") + " · " + r.label);
    E("reason70").textContent = best
      ? "Instead of " +
        r.san +
        (symbols[r.label] || "") +
        " · " +
        (g.isCheckmate() ? "Checkmate" : "Stockfish’s choice")
      : before
        ? (r.side === "w" ? "White" : "Black") +
          " to move. Compare the two continuations."
        : r.reason;
    E("analysis70").dataset.grade = best ? "Best" : r.label;
    E("played70").textContent = "Played " + r.san;
    E("reviewAlternative").textContent = "Best " + r.best;
    E("reviewAlternative").disabled = r.played === r.bestU;
    for (const [id, k] of [
      ["before70", "before"],
      ["played70", "played"],
      ["reviewAlternative", "best"],
    ])
      E(id).setAttribute("aria-pressed", String(k === mode));
    E("variation70").textContent = r.number + " " + r.variation;
    E("note70").textContent =
      "White evaluation · " +
      r.beforeText +
      " → " +
      r.afterText +
      " after " +
      r.san +
      ". " +
      r.note;
  }
  function matches(r) {
    return filter === "All" || r.label === filter;
  }
  function updateSteps() {
    E("reviewPrev").disabled = !rows.some((r, i) => i < chosen && matches(r));
    E("reviewNext").disabled = !rows.some((r, i) => i > chosen && matches(r));
  }
  function select(i, manual = true, showPosition = false) {
    if (!rows[i] || !matches(rows[i])) return;
    touched ||= manual;
    chosen = i;
    mode = "played";
    board(rows[i]);
    list.querySelector("[aria-current]")?.removeAttribute("aria-current");
    const item = list.querySelector('[data-ply="' + i + '"]');
    item.setAttribute("aria-current", "true");
    revealMove(item);
    updateSteps();
    if (showPosition) showBoard();
  }
  function revealMove(item) {
    const box = list.getBoundingClientRect(),
      active = item.getBoundingClientRect();
    if (matchMedia("(max-width:800px)").matches) {
      // Only the top of the move list may fit below the board on a phone.
      list.scrollTop += active.top - box.top - 4;
    } else if (active.top < box.top || active.bottom > box.bottom - 28)
      list.scrollTop += active.top - box.top - (box.height - active.height) / 2;
  }
  function showBoard() {
    if (E("gameReview").classList.contains("hidden")) return;
    const rect = stage.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > innerHeight - 66)
      stage.scrollIntoView({ block: "start" });
  }
  function changeMode(next) {
    if (chosen < 0) return;
    touched = true;
    mode = next;
    board(rows[chosen]);
    showBoard();
  }
  E("before70").onclick = () => changeMode("before");
  E("reviewAlternative").onclick = () => changeMode("best");
  E("played70").onclick = () => changeMode("played");
  E("flip70").onclick = () => {
    flipped = !flipped;
    changeMode(mode);
  };
  E("trainingSide").addEventListener("change", () => {
    flipped = E("trainingSide").value === "b";
    if (chosen >= 0) board(rows[chosen]);
  });
  function step(delta) {
    for (let i = chosen + delta; rows[i]; i += delta)
      if (matches(rows[i])) return select(i, true, true);
  }
  E("reviewPrev").onclick = () => step(-1);
  E("reviewNext").onclick = () => step(1);
  E("reviewWorkspace").addEventListener("keydown", (e) => {
    if (
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      !["ArrowLeft", "ArrowRight"].includes(e.key)
    )
      return;
    e.preventDefault();
    step(e.key === "ArrowLeft" ? -1 : 1);
    if (list.contains(e.target))
      list.querySelector("[aria-current]")?.focus({ preventScroll: true });
  });
  function addMove(r, i) {
    if (!matches(r)) return;
    let pair = list.lastElementChild;
    if (pair?.dataset.number !== r.turn) {
      pair = add(list, "div", "", "pair70");
      pair.dataset.number = r.turn;
      add(pair, "span", r.turn, "number70");
    }
    const move = add(pair, "button", "", "moveButton70");
    move.dataset.ply = i;
    move.dataset.grade = r.label;
    move.dataset.color = r.side;
    const text = r.san + (symbols[r.label] || "");
    add(move, "b", text);
    add(move, "small", r.afterText);
    move.setAttribute(
      "aria-label",
      r.number +
        " " +
        r.san +
        ", " +
        r.label +
        ", White evaluation " +
        r.afterText,
    );
    move.onclick = () => select(i, true, true);
    if (symbols[r.label]) {
      const advice = add(
        pair,
        "button",
        r.number + " " + r.san + " · " + r.label + ". " + r.best + " was best.",
        "advice70",
      );
      advice.dataset.grade = r.label;
      advice.onclick = move.onclick;
    }
  }
  for (const b of filters)
    b.onclick = () => {
      filter = b.dataset.filter;
      list.replaceChildren();
      rows.forEach(addMove);
      refreshCounts();
      select(
        filter === "All" && chosen >= 0 ? chosen : rows.findIndex(matches),
        true,
        true,
      );
    };
  function refreshCounts() {
    for (const b of filters) {
      const category = b.dataset.filter;
      const n =
        category === "All"
          ? rows.length
          : rows.filter((r) => r.label === category).length;
      b.querySelector("strong").textContent = n;
      b.disabled = !n;
      b.setAttribute("aria-pressed", String(filter === category));
    }
    updateSteps();
  }
  function preferred() {
    const side = E("trainingSide").value;
    for (const label of ["Blunder", "Mistake", "Inaccuracy"]) {
      const own = rows.findIndex((r) => r.label === label && r.side === side);
      if (own !== -1) return own;
      const any = rows.findIndex((r) => r.label === label);
      if (any !== -1) return any;
    }
    return 0;
  }
  function display() {
    if (rows.length === 1) {
      E("reviewWorkspace").hidden = false;
      setup(false);
    }
    const i = rows.length - 1;
    addMove(rows[i], i);
    refreshCounts();
    if (!touched) {
      const pick = preferred();
      if (chosen !== pick) select(pick, false);
    }
  }
  E("reviewStart").onclick = async () => {
    if (window.inMatch) return;
    reset();
    const token = run;
    analyzed = input.value;
    E("depth").disabled = input.disabled = E("reviewStart").disabled = true;
    E("reviewStop").hidden = E("reviewStop").disabled = false;
    try {
      status("Loading chess rules and engine…");
      const { Chess } = await import("./assets/chess.mjs");
      if (token !== run) return;
      ChessRules = Chess;
      let game = new Chess();
      if (E("reviewPGN").value.length > 100000)
        throw Error("PGN exceeds 100,000 characters.");
      game.loadPgn(analyzed);
      headers = game.getHeaders();
      let moves = game.history({ verbose: true });
      if (!moves.length) throw Error("Paste a PGN containing moves first.");
      if (moves.length > 240) throw Error("Review supports up to 240 plies.");
      worker = new Worker("./assets/stockfish.js");
      let w = worker;
      function wait(command, match, ms = 20000) {
        return new Promise((resolve, reject) => {
          const timer = setTimeout(
            () => reject(Error("Engine timed out.")),
            ms,
          );
          cancelWait = () => {
            clearTimeout(timer);
            reject(Error("Review stopped."));
          };
          w.onerror = () => {
            clearTimeout(timer);
            reject(Error("Engine could not load."));
          };
          w.onmessage = (e) => {
            let line = String(e.data);
            if (match(line)) {
              clearTimeout(timer);
              cancelWait = null;
              resolve(line);
            }
          };
          w.postMessage(command);
        });
      }
      await wait("uci", (s) => s === "uciok");
      w.postMessage("setoption name Skill Level value 20");
      await wait("isready", (s) => s === "readyok");
      async function evaluate(fen, forced = "") {
        let b = new Chess(fen),
          score = null,
          mate = null,
          pv = "";
        w.postMessage("setoption name Clear Hash");
        w.postMessage("position fen " + fen);
        let line = await wait(
          "go depth " +
            Number(E("depth").value) +
            (forced ? " searchmoves " + forced : ""),
          (s) => {
            let m = s.match(/score (cp|mate) (-?\d+)/);
            if (m && !/lowerbound|upperbound/.test(s)) {
              let n = Number(m[2]);
              pv = s.split(" pv ")[1] || "";
              mate = m[1] === "mate" ? n : null;
              score = m[1] === "mate" ? Math.sign(n) * 100 : n / 100;
            }
            return s.startsWith("bestmove ");
          },
          60000,
        );
        if (score === null) throw Error("No engine score returned.");
        let u = line.split(" ")[1],
          best =
            b
              .moves({ verbose: true })
              .find((m) => m.from + m.to + (m.promotion || "") === u)?.san || u;
        if (forced && forced !== u)
          throw Error("Engine could not verify the played move.");
        return { score, best, u, pv, mate };
      }
      for (let i = 0; i < moves.length; i++) {
        if (token !== run) return;
        let m = moves[i],
          played = m.from + m.to + (m.promotion || "");
        status(`Analyzing move ${i + 1} of ${moves.length}…`);
        let prev = await evaluate(m.before);
        if (token !== run) return;
        let next = played === prev.u ? prev : await evaluate(m.before, played);
        if (token !== run) return;
        let loss = Math.max(0, prev.score - next.score),
          book =
            i === 0 &&
            m.before === new Chess().fen() &&
            ["e4", "d4", "c4", "Nf3"].includes(m.san);
        let label = book
          ? "Established opening"
          : played === prev.u
            ? "Best move"
            : loss >= 2.5
              ? "Blunder"
              : loss >= 1.25
                ? "Mistake"
                : loss >= 0.65
                  ? "Inaccuracy"
                  : "Good move";
        let note = book ? "This is a common opening move." : "";
        let line = new Chess(m.before),
          variation = [];
        for (let u of prev.pv.trim().split(" ").slice(0, 8)) {
          try {
            variation.push(line.move(u).san);
          } catch {
            break;
          }
        }
        const after = new Chess(m.after);
        let reason =
          played === prev.u
            ? "Matches Stockfish’s top choice."
            : prev.best + " was best.";
        if (after.isCheckmate())
          reason =
            "Checkmate. " + (m.color === "w" ? "White" : "Black") + " wins.";
        else if (after.isStalemate()) reason = "Stalemate. The game is drawn.";
        else {
          let reply = after
            .moves({ verbose: true })
            .find((x) => x.san.endsWith("#"));
          if (reply) reason += " " + m.san + " allows " + reply.san + ".";
          else if (
            after.isAttacked(m.to, after.turn()) &&
            !after.isAttacked(m.to, m.color)
          )
            note +=
              " The moved piece is attacked and has no direct defender. Check whether tactics justify leaving it there.";
        }
        let sign = m.color === "w" ? 1 : -1;
        const turn = m.before.split(" ")[5];
        const resultText = (ev) => {
          const position = new Chess(m.before);
          position.move(ev.u);
          if (position.isCheckmate()) return sign === 1 ? "1–0" : "0–1";
          if (position.isDraw()) return "½–½";
          // Stockfish scores are relative to the player who moves at the root.
          // A winning side just used one move of its forced mate.
          return scoreText(
            ev.score * sign,
            ev.mate === null
              ? null
              : (ev.mate > 0 ? ev.mate - 1 : ev.mate) * sign,
          );
        };
        rows.push({
          turn,
          side: m.color,
          reason,
          variation: variation.join(" ") || prev.best,
          beforeText: scoreText(
            prev.score * sign,
            prev.mate === null ? null : prev.mate * sign,
          ),
          afterText: resultText(next),
          bestText: resultText(prev),
          number: turn + (m.color === "w" ? "." : "…"),
          san: m.san,
          label,
          loss,
          best: prev.best,
          bestU: prev.u,
          reply: moves[i + 1]?.san || "",
          pv: variation.slice(0, 3).join(" "),
          played,
          fen: m.before,
          before: prev.score * sign,
          after: next.score * sign,
          note,
        });
        display();
      }
      window.dispatchEvent(new CustomEvent("review66", { detail: rows }));
      stop();
      status(
        "Review complete · " +
          rows.length +
          (rows.length === 1
            ? " move analyzed · Depth "
            : " moves analyzed · Depth ") +
          E("depth").value,
      );
      if (!touched && !E("gameReview").classList.contains("hidden")) {
        const mobile = matchMedia("(max-width:800px)").matches;
        revealMove(list.querySelector("[aria-current]"));
        const anchor = mobile ? stage : E("gameReview");
        if (
          mobile ||
          stage.getBoundingClientRect().bottom > innerHeight ||
          anchor.getBoundingClientRect().top < 0
        )
          anchor.scrollIntoView({ block: "start" });
      }
    } catch (e) {
      if (token === run) {
        stop();
        status(e.message);
      }
    }
  };
})();
