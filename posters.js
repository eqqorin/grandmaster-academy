// Render from a public position only. No user games, progress, account names or vote counts in exported images.
import { Chess } from "./assets/chess.mjs";
function drawPiece(ctx, p, x, y, cell) {
  const icon = window.academyPiece(
    "kqrbnp".indexOf(p.type) + (p.color === "b" ? 6 : 0),
  );
  ctx.save();
  ctx.translate(x + cell * 0.04, y + cell * 0.04);
  ctx.scale((cell * 0.92) / 48, (cell * 0.92) / 48);
  const group = icon.firstElementChild;
  for (const node of group.children) {
    const attr = (k) => node.getAttribute(k) || group.getAttribute(k);
    let path;
    if (node.localName === "circle") {
      path = new Path2D();
      path.arc(+attr("cx"), +attr("cy"), +attr("r"), 0, Math.PI * 2);
    } else path = new Path2D(attr("d"));
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.lineWidth = Number(attr("stroke-width"));
    if (attr("fill") !== "none") {
      ctx.fillStyle = attr("fill");
      ctx.fill(path);
    }
    if (attr("stroke") !== "none") {
      ctx.strokeStyle = attr("stroke");
      ctx.stroke(path);
    }
  }
  ctx.restore();
}
async function render(canvas, row, date, reveal) {
  const game = new Chess(row[1]),
    black = game.turn() === "b",
    moves = row[2].map((m) => game.move(m));
  game.load(row[1]);
  if (reveal) game.move(moves[0].lan);
  const logo = new Image();
  logo.src = "assets/192.png";
  await logo.decode();
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d"),
    gold = "#eac783",
    white = "#fbf6ec",
    sub = "#c5c6ca";
  const text = (
    label,
    x,
    y,
    size,
    color = white,
    weight = 650,
    align = "center",
    width = 923,
  ) => {
    ctx.fillStyle = color;
    ctx.font = weight + " " + size + "px system-ui";
    ctx.textAlign = align;
    ctx.fillText(label, x, y, width);
  };
  const bg = ctx.createLinearGradient(0, 0, 760, 1920);
  bg.addColorStop(0, "#282931");
  bg.addColorStop(0.64, "#17191c");
  bg.addColorStop(1, "#101112");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.drawImage(logo, 242, 140, 86, 86);
  text("Grandmaster Academy", 347, 197, 36, white, 700, "left");
  ctx.fillStyle = gold;
  ctx.fillRect(477, 270, 126, 4);
  text(reveal ? "THE SOLUTION" : "YOUR MOVE", 540, 353, 37, gold, 750);
  text(
    reveal ? moves[0].san : (black ? "Black" : "White") + " to move",
    540,
    459,
    94,
    white,
    800,
  );
  const style = getComputedStyle(document.documentElement);
  const light = style.getPropertyValue("--light").trim(), dark = style.getPropertyValue("--dark").trim();
  const cell = 108,
    x0 = 108,
    y0 = 530,
    xy = (i) => [x0 + (i % 8) * cell, y0 + (i >> 3) * cell];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0, y0, 8 * cell, 8 * cell, 18);
  ctx.clip();
  for (let i = 0; i < 64; i++) {
    const idx = black ? 63 - i : i,
      s = "abcdefgh"[idx % 8] + (8 - (idx >> 3)),
      p = game.get(s);
    const [x, y] = xy(i);
    const last = reveal && [moves[0].from, moves[0].to].includes(s);
    ctx.fillStyle = last
      ? "#f8ca50"
      : ((i % 8) + (i >> 3)) % 2
        ? dark
        : light;
    ctx.fillRect(x, y, cell, cell);
    if (last) {
      ctx.strokeStyle = "#bc7b0c";
      ctx.lineWidth = 6;
      ctx.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
    }
    if (p) drawPiece(ctx, p, x, y, cell);
  }
  ctx.restore();
  for (let i = 0; i < 8; i++) {
    text(
      (black ? "hgfedcba" : "abcdefgh")[i],
      x0 + cell * (i + 0.5),
      y0 + cell * 8 + 33,
      25,
      sub,
    );
    text(
      String(black ? i + 1 : 8 - i),
      x0 - 25,
      y0 + cell * (i + 0.5) + 8,
      25,
      sub,
    );
  }
  text(
    reveal ? moves.map((m) => m.san).join("   ") : "What would you play?",
    540,
    1520,
    53,
    white,
    740,
  );
  text("gmacademy.app/?pick=" + date, 540, 1624, 40, gold, 740);
  text("PLAY THIS POSITION   •   FREE", 540, 1685, 25, sub, 590);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error())),
      "image/png",
    ),
  );
}
export function addPosters(parent, row, date, url) {
  const more = document.createElement("details");
  more.className = "posters67";
  more.innerHTML =
    '<summary>Create a puzzle post</summary><small>Portrait PNGs for Shorts and Stories. Only the public board is used.</small><div class="pair67"></div><button type="button">Copy puzzle link</button><p role="status"></p>';
  const note = more.querySelector("p"),
    pair = more.querySelector(".pair67");
  more.querySelector("button").onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      note.textContent = "Puzzle link copied.";
    } catch {
      note.textContent = url;
    }
  };
  more.ontoggle = async () => {
    if (!more.open || pair.children.length) return;
    for (const reveal of [false, true]) {
      const frame = document.createElement("div"),
        picture = document.createElement("canvas"),
        btn = document.createElement("button");
      picture.setAttribute(
        "aria-label",
        reveal ? "Answer image" : "Challenge image",
      );
      btn.type = "button";
      btn.disabled = true;
      btn.textContent = reveal ? "Save answer" : "Save puzzle";
      frame.append(picture, btn);
      pair.append(frame);
      try {
        const blob = await render(picture, row, date, reveal),
          file = new File(
            [blob],
            "GMA-" + (reveal ? "Answer-" : "Puzzle-") + date + ".png",
            { type: "image/png" },
          );
        btn.disabled = false;
        btn.onclick = async () => {
          if (navigator.canShare?.({ files: [file] })) {
            try {
              await navigator.share({ files: [file] });
              return;
            } catch (e) {
              if (e.name === "AbortError") return;
            }
          }
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = file.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        };
      } catch {
        pair.replaceChildren();
        note.textContent =
          "Could not prepare images. You can still copy the link.";
        return;
      }
    }
  };
  parent.append(more);
}
