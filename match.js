import {
  Chess,
  request,
  root,
  el,
  add,
  button,
  nav,
  panel,
  controls,
  field,
  paint,
  mount,
  sideName,
  link,
  savePGN,
} from "./ui68.js?v=78";
const match = (task, args = {}) => request("exhibition", { task, ...args });
const opposite = (c) => (c === "w" ? "b" : "w");
let serial = 0,
  watching = false,
  clock,
  timeout,
  bannerRev = 0,
  visibleMatch = null;
const here = () => root("showmatch");
export function stopExhibition() {
  watching = false;
  serial++;
  clearInterval(clock);
  clearTimeout(timeout);
}
export async function banner() {
  const b = el("banner68"),
    token = ++bannerRev;
  if (document.hidden || window.inMatch) return;
  try {
    const s = await match("summary");
    if (token !== bannerRev) return;
    b.hidden = !s.active;
    if (s.active)
      b.textContent =
        "♛  Eqqorin vs. The Academy  ·  " +
        (s.deadline
          ? s.host || s.voted
            ? "Voting open"
            : "Vote now"
          : s.host
            ? "Your move"
            : "View game") +
        "  ›";
  } catch {
    if (token === bannerRev) b.hidden = true;
  }
}
export async function exhibition(id = null, task = "read", args = {}) {
  stopExhibition();
  watching = true;
  const token = serial;
  const r = here();
  r.textContent = "Checking the exhibition…";
  try {
    const data = await match(task, { id, ...args });
    if (token !== serial) return;
    r.replaceChildren();
    const current = data.game;
    if (!Array.isArray(data.recent)) throw Error("Exhibition unavailable.");
    const live = !current?.result,
      latest = !current || current.id === data.recent[0]?.id;
    function create() {
      const host = panel(r);
      add(host, "small", "HOST CONTROLS");
      add(host, "h3", "Start a new exhibition");
      add(
        host,
        "p",
        "Choose your color. If the Academy plays White, the first 24-hour vote opens immediately. Otherwise it opens when you play your first move.",
      );
      const side = add(host, "select");
      side.setAttribute("aria-label", "Eqqorin plays");
      side.add(new Option("Eqqorin plays Black", "b"));
      side.add(new Option("Eqqorin plays White", "w"));
      button(
        host,
        "Start exhibition",
        () => {
          if (
            confirm("Start the public match as " + sideName(side.value) + "?")
          )
            return exhibition(current?.id || null, "start", {
              side: side.value,
            });
        },
        true,
      );
    }
    if (!current) {
      const box = panel(r);
      add(box, "h3", "One board. Everyone against Eqqorin.");
      add(
        box,
        "p",
        "The host has not opened the first game yet. Each Academy turn lasts 24 hours. You can watch as a guest and vote with a verified account.",
      );
      button(box, "Refresh", () => exhibition());
      if (data.host) create();
      else if (!data.verified) nav(box, "Sign in", "account");
      return;
    }
    visibleMatch = current.id;
    const g = current,
      moves = g.plies,
      player = data.host ? g.host_side : opposite(g.host_side);
    const full = new Chess();
    for (const m of moves) full.move(m.uci);
    const pick = g.deadline !== null,
      offset = Date.parse(data.serverTime) - Date.now();
    const gameTitle = "Exhibition " + g.edition;
    full.header(
      "Event",
      "Eqqorin vs. The Academy",
      "Round",
      String(g.edition),
      "White",
      g.host_side === "w" ? "Eqqorin" : "The Academy",
      "Black",
      g.host_side === "b" ? "Eqqorin" : "The Academy",
      "Result",
      g.result || "*",
    );
    let ply = moves.length,
      flip = player === "b",
      choice = null;
    const ui = mount("showmatch");
    add(ui.right, "small", gameTitle + " · Unrated");
    add(
      ui.right,
      "h3",
      g.result
        ? g.result + " · " + g.reason
        : pick
          ? "Academy vote"
          : "Eqqorin to move",
    );
    add(
      ui.right,
      "small",
      "Eqqorin · " +
        sideName(g.host_side) +
        "   /   Academy · " +
        sideName(opposite(g.host_side)),
    );
    if (data.notice === "stale")
      add(ui.right, "p", "The position changed. Your last action was skipped.");
    const start = add(ui.right, "strong", "", "gold68");
    function tick() {
      if (!pick || !live) return;
      const left = Math.max(
        0,
        Math.ceil((Date.parse(g.deadline) - Date.now() - offset) / 1000),
      );
      start.textContent = left
        ? "Voting closes in " +
          Math.floor(left / 3600) +
          "h " +
          Math.floor((left % 3600) / 60) +
          "m " +
          (left % 60) +
          "s"
        : "Closing the vote…";
      if (!left) {
        clearInterval(clock);
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          if (token === serial) exhibition(g.id);
        }, 1400);
      }
    }
    if (pick && live) {
      clock = setInterval(tick, 1000);
      tick();
      if (g.extensions)
        add(
          ui.right,
          "small",
          "No votes in the previous window. Voting has reopened on the same position.",
        );
    }
    const info = add(ui.right, "div", "", "block68");
    const note = field(
      ui.right,
      "Optional public explanation",
      "textarea",
      220,
    );
    note.parentElement.hidden = true;
    const movesBar = controls(ui.left),
      history = add(ui.right, "div", "", "moveGrid68");
    const go = (p) => {
      ply = Math.min(moves.length, Math.max(0, p));
      choice = null;
      render();
    };
    const first = button(movesBar, "Start", () => go(0)),
      back = button(movesBar, "Back", () => go(ply - 1)),
      next = button(movesBar, "Next", () => go(ply + 1)),
      end = button(movesBar, "Latest", () => go(moves.length));
    button(movesBar, "Flip", () => {
      flip = !flip;
      render();
    });
    const detail = add(ui.right, "div", "", "results68");
    function render() {
      const position = new Chess();
      for (const m of moves.slice(0, ply)) position.move(m.uci);
      const atEnd = ply === moves.length,
        canPlay =
          atEnd &&
          live &&
          data.verified &&
          (data.host ? !pick : pick && !data.mine);
      first.disabled = back.disabled = ply === 0;
      end.disabled = next.disabled = atEnd;
      info.replaceChildren();
      detail.replaceChildren();
      history.replaceChildren();
      note.parentElement.hidden = !(canPlay && data.host);
      ui.turn.textContent = !atEnd
        ? "Replay · " + ply + " / " + moves.length
        : g.result
          ? "Final position"
          : sideName(position.turn()) +
            " to move" +
            (position.isCheck() ? " · Check" : "");
      for (const control of [first, back, next, end])
        control.hidden = !moves.length;
      movesBar.hidden = !!choice;
      if (choice) {
        ui.left.append(note.parentElement, info);
      } else {
        history.before(info, note.parentElement);
      }
      if (choice) {
        position.move(choice.lan);
        ui.turn.textContent = "Preview · " + choice.san;
        add(
          info,
          "strong",
          data.host
            ? "Publish " + choice.san + "?"
            : "Vote for " + choice.san + "?",
        );
        add(
          info,
          "small",
          data.host
            ? "Your move opens the next vote unless the game ends."
            : "Your vote is final for this turn.",
        );
        const confirmRow = controls(info);
        button(
          confirmRow,
          data.host ? "Play move" : "Confirm vote",
          () =>
            exhibition(g.id, data.host ? "reply" : "vote", {
              seq: g.revision,
              move: choice.lan,
              ...(data.host ? { note: note.value.trim() } : {}),
            }),
          true,
        );
        button(confirmRow, "Change move", () => {
          choice = null;
          render();
        });
      } else if (!atEnd)
        button(info, "Return to current board", () => go(moves.length), true);
      else if (canPlay)
        add(
          info,
          "p",
          data.host
            ? "Select your reply on the board."
            : "Choose a legal move, then confirm your vote. Choices stay hidden until the deadline.",
        );
      else if (data.mine && live)
        add(
          info,
          "p",
          "Your vote · " +
            position.moves({ verbose: true }).find((m) => m.lan === data.mine)
              ?.san +
            ". Return when voting closes.",
        );
      else if (live && pick && !data.verified) {
        add(info, "p", "Sign in with a verified email to vote.");
        nav(info, "Sign in", "account", true);
      } else if (live)
        add(
          info,
          "p",
          pick
            ? "The votes are private until the deadline."
            : "The next vote opens after Eqqorin replies.",
        );
      paint(
        ui,
        position,
        flip,
        canPlay && !choice
          ? (m) => {
              choice = m;
              render();
            }
          : null,
      );
      moves.forEach((m, i) => {
        const b = button(history, (i % 2 ? "" : i / 2 + 1 + ". ") + m.san, () =>
          go(i + 1),
        );
        if (ply === i + 1) b.setAttribute("aria-current", "step");
      });
      const m = moves[ply - 1];
      if (m?.note) {
        add(detail, "strong", "Eqqorin’s note");
        add(detail, "p", m.note);
      }
      if (m?.votes) {
        const before = new Chess();
        for (const x of moves.slice(0, ply - 1)) before.move(x.uci);
        const total = m.votes.reduce((a, v) => a + v.votes, 0);
        add(
          detail,
          "strong",
          "Academy played " +
            m.san +
            " · " +
            total +
            (total === 1 ? " vote" : " votes"),
        );
        if (m.votes[0]?.votes === m.votes[1]?.votes)
          add(detail, "small", "A random draw decided the tie.");
        for (const v of m.votes) {
          const row = add(detail, "div", "", "tally67");
          add(
            row,
            "b",
            before.moves({ verbose: true }).find((x) => x.lan === v.move)
              ?.san || v.move,
          );
          const bar = add(row, "progress");
          bar.max = total;
          bar.value = v.votes;
          add(row, "small", String(v.votes));
        }
      }
    }
    render();
    const footer = panel(r),
      bar = controls(footer);
    button(bar, "Refresh game", () => exhibition(g.id));
    link(
      bar,
      "Share match",
      new URL("./?exhibition=" + g.id, location.href).href,
      "Eqqorin vs. The Academy · " + gameTitle,
    );
    if (!live) {
      savePGN(bar, full, "Academy-Exhibition-" + g.edition);
      button(bar, "Study this game", () => {
        page("importGame");
        el("text66").value = full.pgn();
      });
    }
    const rules = add(footer, "details");
    add(rules, "summary", "Voting rules");
    add(
      rules,
      "p",
      "Each verified account gets one vote per Academy turn. The most popular move wins. Ties are drawn at random. With no votes, another 24 hours opens on the same position. Eqqorin replies without a clock. No Elo or XP is at stake. Individual ballots are erased at settlement. Only vote totals by move are published.",
    );
    if (live && data.host)
      button(rules, "Resign exhibition", () => {
        if (confirm("Resign the exhibition and award the win to the Academy?"))
          return exhibition(g.id, "resign", { seq: g.revision });
      });
    if (data.recent.length > 1) {
      const select = add(footer, "select");
      select.setAttribute("aria-label", "Exhibition archive");
      for (const item of data.recent)
        select.add(
          new Option(
            "Game " + item.edition + " · " + (item.result || "In progress"),
            item.id,
          ),
        );
      select.value = g.id;
      select.onchange = () => exhibition(select.value);
    }
    if (data.host && !live && latest) create();
    if (live && !pick && !data.host)
      timeout = setTimeout(() => {
        if (token === serial && ply === moves.length && !document.hidden)
          exhibition(g.id);
      }, 60000);
  } catch (e) {
    if (token !== serial) return;
    r.replaceChildren();
    const box = panel(r);
    add(
      box,
      "p",
      task === "read"
        ? "Could not load this match."
        : "The action could not be confirmed. Check the latest board before retrying.",
    );
    button(box, "Latest game", () => exhibition());
  }
}
document.addEventListener("visibilitychange", () => {
  if (
    !document.hidden &&
    watching &&
    here().querySelector("textarea")?.value === "" &&
    !here().querySelector(".turn68")?.textContent.startsWith("Preview")
  )
    exhibition(visibleMatch);
});
