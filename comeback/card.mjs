import { Chess } from "/assets/chess.mjs";
export async function card(c, generic = false) {
  const surface = document.createElement("canvas");
  surface.width = 1200;
  surface.height = 630;
  const ctx = surface.getContext("2d");
  const paint = ctx.createLinearGradient(0, 0, 1200, 630);
  paint.addColorStop(0, "#382b19");
  paint.addColorStop(0.58, "#111211");
  paint.addColorStop(1, "#191a16");
  ctx.fillStyle = paint;
  ctx.fillRect(0, 0, 1200, 630);
  const gold = "#f3c571";
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.roundRect(51, 54, 522, 522, 12);
  ctx.fill();
  const cells = new Chess(c.fen).board().flat();
  if (c.player_color === "b") cells.reverse();
  const sprites = new Map();
  await Promise.all(
    cells.map(async (p, i) => {
      const x = 56 + 64 * (i % 8),
        y = 59 + 64 * (i >> 3);
      ctx.fillStyle = (i + (i >> 3)) % 2 ? "#997450" : "#f5e1be";
      ctx.fillRect(x, y, 64, 64);
      if (!p) return;
      const slot = "kqrbnp".indexOf(p.type) + (p.color === "b" ? 6 : 0);
      if (!sprites.has(slot)) {
        const svg = window.academyPiece(slot);
        svg.setAttribute("width", "128");
        svg.setAttribute("height", "128");
        const image = new Image();
        image.src =
          "data:image/svg+xml;charset=utf-8," +
          encodeURIComponent(new XMLSerializer().serializeToString(svg));
        sprites.set(
          slot,
          image.decode().then(() => image),
        );
      }
      ctx.drawImage(await sprites.get(slot), x + 1, y + 1, 62, 62);
    }),
  );
  function label(str, size, x, y, color = "#fff7e7") {
    ctx.fillStyle = color;
    ctx.font = "bold " + size + "px Arial,sans-serif";
    ctx.fillText(str, x, y, 536);
  }
  label("G M   A C A D E M Y", 29, 630, 112, gold);
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.roundRect(630, 157, 425, 57, 10);
  ctx.fill();
  label(
    generic
      ? "COMEBACK CHALLENGE"
      : (c.survival_probability < 50 ? "ONLY " : "") +
          c.survival_probability +
          "% SURVIVAL CHANCE",
    26,
    650,
    195,
    "#191611",
  );
  ["CAN YOU", "SAVE THIS", "POSITION?"].forEach((s, i) =>
    label(s, 84, 625, 312 + i * 82),
  );
  label(
    generic
      ? "WIN OR DRAW   /   VS STOCKFISH 19"
      : "PLAY " +
          (c.player_color === "w" ? "WHITE" : "BLACK") +
          "   /   VS STOCKFISH 19",
    25,
    630,
    553,
    gold,
  );
  const bytes = await new Promise((resolve) =>
    surface.toBlob(resolve, "image/jpeg", 0.93),
  );
  if (!bytes) throw Error();
  return new File([bytes], "GM-Academy-Comeback.jpg", { type: bytes.type });
}
