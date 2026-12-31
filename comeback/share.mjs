import { request, url } from "./api.mjs";
import { Chess } from "/assets/chess.mjs";
import { Engine } from "./engine.mjs";
export async function create(button, { before, played, cp, opening = "" }) {
  const board = new Chess(before);
  board.move(played);
  if (board.isGameOver()) {
    button.textContent = "This game is already over";
    return;
  }
  const engine = new Engine();
  let odds;
  try {
    button.textContent = "Checking survival odds…";
    await engine.start();
    const reading = await engine.search(board.fen());
    odds = reading.opponentSurvival;
  } finally {
    engine.close();
  }
  const { id } = await request("/functions/v1/comeback-create", {
    before,
    played,
    cp: Math.max(-100000, Math.min(-1, Math.round(cp))),
    opening,
    odds,
  });
  const link = url({ id }),
    note = document.createElement("span"),
    play = document.createElement("a");
  play.href = link;
  play.textContent = "Play this comeback →";
  note.setAttribute("role", "status");
  note.style.cssText = play.style.cssText =
    "display:block;overflow-wrap:anywhere;padding:6px 0;grid-column:1/-1";
  button.after(note, play);
  button.textContent = "Copy challenge link";
  button.disabled = false;
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link);
      note.textContent = "Challenge link copied.";
    } catch {
      note.textContent = link;
      note.style.userSelect = "all";
    }
  };
  await button.onclick();
}
export function quick(parent, moments) {
  const options = moments.filter((m) => m.loss >= 100 && m.cp < 0);
  if (!options.length) return;
  const group = document.createElement("div");
  group.style.cssText = "max-width:100%;flex-basis:100%;text-align:center";
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Choose a comeback");
  select.style.cssText =
    "max-width:100%;padding:8px;background:#191917;color:#ffdfa0;border-radius:8px";
  for (const m of options) {
    const game = new Chess(m.fen),
      n = game.moveNumber(),
      move = game.move(m.played);
    select.add(
      new Option(
        n +
          (move.color === "w" ? ". " : "… ") +
          move.san +
          (m.loss >= 200 ? "??" : "?"),
      ),
    );
  }
  const share = document.createElement("button");
  share.textContent = "Create & Share Comeback Challenge";
  share.style.cssText = "white-space:normal;max-width:100%;height:auto";
  share.onclick = async () => {
    share.disabled = select.disabled = true;
    const m = options[select.selectedIndex];
    try {
      await create(share, { before: m.fen, played: m.played, cp: m.cp });
    } catch {
      share.textContent = "Try sharing again";
    } finally {
      share.disabled = select.disabled = false;
    }
  };
  const original = share.onclick;
  select.onchange = () => {
    while (share.nextSibling) share.nextSibling.remove();
    share.onclick = original;
    share.textContent = "Create & Share Comeback Challenge";
  };
  group.append(select, share);
  parent.append(group);
}
