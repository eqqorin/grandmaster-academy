(() => {
  const E = (id) => document.getElementById(id);
  let worker,
    run = 0,
    rows = [],
    ChessRules,
    chosen = 0;
  const status = (s) => (E("reviewStatus").textContent = s);
  window.addEventListener("liveStart", stop);
  function stop() {
    run++;
    if (worker) {
      worker.terminate();
      worker = null;
    }
    E("depth").disabled = false;
    E("reviewStart").disabled = false;
    E("reviewStop").disabled = true;
  }
  E("reviewStop").onclick = () => {
    stop();
    status("Review stopped. Partial results retained.");
  };
  E("reviewCurrent").onclick = () => {
    E("pgnout").click();
    E("reviewPGN").value = E("pgnbox").value;
    E("trainingSide").value=E("aside").value;
    page("gameReview");
  };
  function explore(i, alternative = false) {
    if (!rows.length || !ChessRules) return;
    chosen = Math.max(0, Math.min(rows.length - 1, i));
    let r = rows[chosen],
      g = new ChessRules(r.fen),
      m = alternative ? r.bestU : r.played;
    try {
      g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    } catch {}
    E("reviewPosition").textContent =
      r.number +
      " " +
      (alternative ? r.best : r.san) +
      " · " +
      (alternative ? "Engine alternative" : r.label);
    let b = E("reviewBoard");
    b.replaceChildren();
    for (let j = 0; j < 64; j++) {
      let sq = "abcdefgh"[j % 8] + (8 - (j >> 3)),
        p = g.get(sq),
        d = document.createElement("div");
      d.className =
        "sq " +
        (((j >> 3) + (j % 8)) % 2 ? "dark" : "light") +
        " " +
        (p?.color === "w" ? "white" : "black");
      d.textContent = p
        ? glyph[p.color === "w" ? p.type.toUpperCase() : p.type]
        : "";
      if (sq === m.slice(0, 2) || sq === m.slice(2, 4))
        d.style.boxShadow = "inset 0 0 0 4px #e7c47b";
      const coord = document.createElement("span");
      coord.className = "coord";
      coord.textContent = sq;
      d.append(coord);
      b.append(d);
    }
  }
  E("reviewPrev").onclick = () => explore(chosen - 1);
  E("reviewNext").onclick = () => explore(chosen + 1);
  E("reviewAlternative").onclick = () => explore(chosen, true);
  function display() {
    E("reviewRows").replaceChildren();
    let counts = { Blunder: 0, Mistake: 0, Inaccuracy: 0 };
    for (const [i, r] of rows.entries()) {
      if (r.label in counts) counts[r.label]++;
      let d = document.createElement("details");
      d.className = "panel";
      let s = document.createElement("summary");
      s.textContent = `${r.number} ${r.san} · ${r.label} · ${r.loss.toFixed(2)} estimated loss`;
      d.append(s);
      d.addEventListener("toggle", () => {
        if (d.open) explore(i);
      });
      let b = document.createElement("button");
      b.textContent = "Show position";
      b.onclick = () => {
        explore(i);
        E("reviewBoard").scrollIntoView({ block: "center" });
      };
      d.append(b);
      for (const t of [
        `Engine alternative: ${r.best}`,
        `White evaluation: ${r.before.toFixed(2)} → ${r.after.toFixed(2)}`,
        r.note,
      ]) {
        let p = document.createElement("p");
        p.textContent = t;
        d.append(p);
      }
      E("reviewRows").append(d);
    }
    E("reviewSummary").textContent =
      `${rows.length} half-move${rows.length === 1 ? "" : "s"} reviewed · ${counts.Blunder} blunders · ${counts.Mistake} mistakes · ${counts.Inaccuracy} inaccuracies`;
    let svg = E("reviewGraph");
    svg.replaceChildren();
    if (rows.length) {
      let ns = "http://www.w3.org/2000/svg",
        line = document.createElementNS(ns, "polyline"),
        vals = [rows[0].before, ...rows.map((r) => r.after)];
      line.setAttribute(
        "points",
        vals
          .map(
            (v, i) =>
              `${10 + (300 * i) / (vals.length - 1)},${50 - 40 * Math.tanh(v / 4)}`,
          )
          .join(" "),
      );
      line.setAttribute("fill", "none");
      line.setAttribute("stroke", "#e7c47b");
      line.setAttribute("stroke-width", "2");
      svg.append(line);
    }
  }
  E("reviewStart").onclick = async () => {
    stop();
    let token = run;
    E("trainSummary").hidden = true;
    rows = [];
    display();
    E("depth").disabled = true;
    E("reviewStart").disabled = true;
    E("reviewStop").disabled = false;
    try {
      status("Loading chess rules and engine…");
      const { Chess } = await import("./assets/chess.mjs");
      if (token !== run) return;
      ChessRules = Chess;
      let game = new Chess();
      if (E("reviewPGN").value.length > 100000)
        throw Error("PGN exceeds 100,000 characters.");
      game.loadPgn(E("reviewPGN").value);
      let moves = game.history({ verbose: true });
      if (!moves.length) throw Error("Paste a PGN containing moves first.");
      if (moves.length > 240) throw Error("Review supports up to 240 plies.");
      worker = new Worker("./assets/stockfish.js");
      let w = worker;
      function wait(command, match, ms = 20000) {
        return new Promise((resolve, reject) => {
          let timer = setTimeout(() => reject(Error("Engine timed out.")), ms);
          w.onerror = () => {
            clearTimeout(timer);
            reject(Error("Engine could not load."));
          };
          w.onmessage = (e) => {
            let line = String(e.data);
            if (match(line)) {
              clearTimeout(timer);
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
        return { score, best, u, pv };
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
        let note = book
          ? "A recognized mainstream opening move. Small engine differences are not a reason to avoid it."
          : label === "Best move"
            ? "Matches the engine recommendation."
            : "Compare the two moves on the board. Engine estimates alone do not establish a tactical explanation.";
        let line = new Chess(m.before),
          variation = [];
        for (let u of prev.pv.trim().split(" ").slice(0, 8)) {
          try {
            variation.push(line.move(u).san);
          } catch {
            break;
          }
        }
        note +=
          " Engine line (estimate): " + (variation.join(" ") || prev.best);
        let after = new Chess(m.after);
        if (after.isCheckmate()) note += " Checkmate on the board.";
        else if (after.isStalemate()) note += " This is stalemate.";
        else {
          let reply = after
            .moves({ verbose: true })
            .find((x) => x.san.endsWith("#"));
          if (reply) note += " Verified mate threat: " + reply.san;
          else if (
            after.isAttacked(m.to, after.turn()) &&
            !after.isAttacked(m.to, m.color)
          )
            note +=
              " The moved piece is attacked and has no direct defender. Check whether tactics justify leaving it there.";
        }
        let sign = m.color === "w" ? 1 : -1;
        rows.push({
          number: Math.floor(i / 2) + 1 + (m.color === "w" ? "." : "…"),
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
      window.dispatchEvent(new CustomEvent("review66",{detail:rows}));
      explore(0);
      stop();
      status("Review complete. Select any move to explore its position.");
    } catch (e) {
      if (token === run) {
        stop();
        status(e.message);
      }
    }
  };
})();
