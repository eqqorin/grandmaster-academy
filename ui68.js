import { request } from "./online.js?v=125";
import { Chess } from "./assets/chess.mjs";
export { Chess, request };
export const el = (id) => document.getElementById(id);
export const events = (task, args = {}) => request("events", { task, ...args });
export const sideName = (s) => (s === "w" ? "White" : "Black");
export const root = (id) => el(id).querySelector(".body68");
export const key = (k) => "gm-v68:" + window.academyLocalProfile + ":" + k;
export function read(k, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key(k))) ?? fallback;
  } catch {
    return fallback;
  }
}
export function store(k, value) {
  try {
    localStorage.setItem(key(k), JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function add(parent, tag, text = "", cls = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  parent.append(n);
  return n;
}
export const panel = (parent) => add(parent, "div", "", "panel block68");
export const controls = (parent) => add(parent, "div", "", "controls");
export function button(parent, label, act, primary = false) {
  const n = add(parent, "button", label, primary ? "primary" : "");
  n.type = "button";
  n.onclick = async () => {
    if (n.disabled) return;
    let pending = false;
    parent.querySelector(":scope > .error68")?.remove();
    try {
      const result = act(n);
      if (result?.then) {
        pending = true;
        n.disabled = true;
        await result;
      }
    } catch (e) {
      add(
        parent,
        "small",
        e.message || "Please retry.",
        "error68",
      ).setAttribute("role", "status");
    } finally {
      if (pending) n.disabled = false;
    }
  };
  return n;
}
export function field(parent, title, kind = "input", limit = 200) {
  const label = add(parent, "label", title),
    input = add(label, kind);
  input.maxLength = limit;
  input.setAttribute("aria-label", title);
  return input;
}
export function nav(parent, label, id, primary = false) {
  return button(parent, label, () => page(id), primary);
}
export function link(parent, title, url, text) {
  button(parent, title, async () => {
    if (navigator.share)
      try {
        await navigator.share({ title: "Grandmaster Academy", text, url });
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    const output =
      parent.querySelector(".link68") || add(parent, "small", "", "link68");
    try {
      await navigator.clipboard.writeText(url);
      output.textContent = "Link copied.";
    } catch {
      output.replaceChildren();
      const f = add(output, "input");
      f.value = url;
      f.readOnly = true;
      f.setAttribute("aria-label", "Share link");
      f.select();
    }
  });
}
export function savePGN(parent, g, name) {
  button(parent, "Save PGN", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([g.pgn()], { type: "application/x-chess-pgn" }),
    );
    a.download = name + ".pgn";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  });
}
const permanent = new Map(
  [...document.querySelectorAll(".hub68 .board")].map((n) => [n.id, n]),
);
export function mount(id) {
  const r = root(id);
  r.replaceChildren();
  const main = add(r, "div", "", "layout lab68"),
    left = panel(main),
    right = panel(main),
    turn = add(left, "strong", "", "turn68");
  const board = permanent.get(id + "Board");
  board.hidden = false;
  board.replaceChildren();
  left.append(board);
  const promotion = controls(left);
  promotion.classList.add("promo68");
  return { main, left, right, turn, board, promotion };
}
export function paint(ui, g, flipped, act = null, mark = null) {
  let selected = "";
  const last = mark || g.history({ verbose: true }).at(-1),
    types = "kqrbnp",
    names = ["king", "queen", "rook", "bishop", "knight", "pawn"];
  function draw() {
    ui.board.replaceChildren();
    window.academyDrag?.(ui.board,act?g:null,()=>selected);
    ui.promotion.replaceChildren();
    const moves = selected ? g.moves({ square: selected, verbose: true }) : [];
    for (let i = 0; i < 64; i++) {
      const j = flipped ? 63 - i : i,
        s = "abcdefgh"[j % 8] + (8 - (j >> 3)),
        p = g.get(s),
        ix = p ? types.indexOf(p.type) : -1;
      const b = add(
        ui.board,
        "button",
        p ? (p.color === "w" ? "♔♕♖♗♘♙" : "♚♛♜♝♞♟")[ix] : "",
        "sq " +
          (((i % 8) + (i >> 3)) % 2 ? "dark" : "light") +
          (p?.color === "w" ? " white" : " black"),
      );
      b.type = "button";
      b.dataset.square = s;
      b.setAttribute(
        "aria-label",
        s + (p ? " " + sideName(p.color) + " " + names[ix] : " empty"),
      );
      b.classList.toggle("last", s === last?.from || s === last?.to);
      b.classList.toggle("selected", s === selected);
      b.classList.toggle(
        "legal",
        moves.some((m) => s === m.to),
      );
      if (i >= 56 || i % 8 === 0) add(b, "span", s, "coord");
      if (!act) {
        b.tabIndex = -1;
        b.setAttribute("aria-disabled", "true");
        continue;
      }
      b.onclick = () => {
        if (p?.color === g.turn()) {
          selected = selected === s ? "" : s;
          draw();
          return;
        }
        const options = moves.filter((m) => m.to === s);
        if (options.length === 1) {
          act(options[0]);
          return;
        }
        ui.promotion.replaceChildren();
        if (options.length > 1)
          for (const m of options) {
            const pick = button(ui.promotion, "", () => act(m));
            pick.setAttribute(
              "aria-label",
              "Promote to " + names[types.indexOf(m.promotion)],
            );
            pick.append(
              window.academyPiece(
                types.indexOf(m.promotion) + (g.turn() === "b" ? 6 : 0),
              ),
            );
          }
        else if (selected) {
          selected = "";
          draw();
        }
      };
    }
  }
  draw();
}
export function progress(parent, count, total) {
  const bar = add(parent, "progress");
  bar.max = total;
  bar.value = Math.min(total, count);
  bar.setAttribute("aria-label", count + " of " + total);
  return bar;
}
export function blocked(parent) {
  add(
    parent,
    "p",
    "Sign in and finish setting up your account.",
  );
  nav(parent, "Account", "account");
  nav(parent, "Play online", "online");
}
