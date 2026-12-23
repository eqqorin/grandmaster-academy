// No camera uploads. Rectify the selected quadrilateral and match similar squares against labels on this image.
function homography([[a, b], [c, d], [e, f], [g, h]]) {
  const x = c - e,
    y = d - f,
    u = g - e,
    v = h - f,
    s = a - c + e - g,
    t = b - d + f - h,
    det = x * v - u * y;
  if (Math.abs(det) < 32) throw Error();
  const k = (s * v - u * t) / det,
    l = (x * t - s * y) / det;
  return (i, j) => [
    (a + (c - a + k * c) * i + (g - a + l * g) * j) / (1 + k * i + l * j),
    (b + (d - b + k * d) * i + (h - b + l * h) * j) / (1 + k * i + l * j),
  ];
}
export function detect(pixels, width, height, corners) {
  const transform = homography(corners),
    tiles = [];
  for (let i = 0; i < 64; i++) {
    const sig = [],
      edges = [];
    for (let y = 0; y < 24; y++)
      for (let x = 0; x < 24; x++) {
        const [a, b] = transform(
          ((i % 8) + (x + 0.5) / 24) / 8,
          ((i >> 3) + (y + 0.5) / 24) / 8,
        );
        const z =
          4 *
          (Math.min(height - 1, Math.max(0, Math.floor(b))) * width +
            Math.min(width - 1, Math.max(0, Math.floor(a))));
        const gray = (pixels[z] * 3 + pixels[z + 1] * 6 + pixels[z + 2]) / 10;
        sig.push(gray);
        if (
          (x === 2 || x === 21 || y === 2 || y === 21) &&
          x >= 2 &&
          x <= 21 &&
          y >= 2 &&
          y <= 21
        )
          edges.push(gray);
      }
    const floor = edges.sort((a, b) => a - b)[edges.length >> 1];
    let changes = 0;
    for (let j = 0; j < sig.length; j++) {
      const x = j % 24,
        y = (j / 24) | 0;
      sig[j] =
        x < 3 || y < 3 || x > 20 || y > 20
          ? 0
          : Math.max(-1, Math.min(1, (sig[j] - floor) / 45));
      if (Math.abs(sig[j]) > 0.63) changes++;
    }
    tiles.push({ sig, piece: changes > 17 ? "?" : "." });
  }
  return tiles;
}
export function startScanner(root, accept) {
  root.insertAdjacentHTML(
    "beforeend",
    `<div class="panel stack66"><p>Photograph the board from above, or choose a screenshot. Photos stay on this device.</p>
 <label>Take or choose a photo<input type="file" accept="image/*" id="scanImage66"></label>
 <p id="scanNote66" role="status"></p>
 <canvas hidden></canvas>
 <div class="controls"><button id="undoCorner66" hidden>Undo corner</button><button id="scanAll66" hidden>Use full image</button></div>
 <div id="labels66" hidden><p>Tap a piece symbol, then its square on the photo. Gold dots mark likely pieces. Similar pieces can be matched automatically. Check every square, including unmarked ones.</p>
 <div class="box66"></div><div class="controls"><button id="emptyTile66">Empty</button><button id="matchTile66">Match similar</button></div>
 <label><input type="checkbox" id="rotate66"> Black at the bottom</label>
 <button id="doneScan66" class="primary">Review in board editor</button></div></div>`,
  );
  const canvas = root.querySelector("canvas"),
    ctx = canvas.getContext("2d"),
    el = (id) => (globalThis.academyViews ?? document).getElementById(id),
    note = el("scanNote66"),
    labels = el("labels66"),
    file = el("scanImage66");
  let points = [],
    tiles,
    ink = "K",
    original,
    request = 0;
  const chars = "KQRBNPkqrbnp",
    glyphs = "♔♕♖♗♘♙♚♛♜♝♞♟";
  const step = ["top left", "top right", "bottom right", "bottom left"];
  function redraw() {
    ctx.putImageData(original, 0, 0);
    labels.hidden = !tiles;
    el("undoCorner66").hidden = !points.length;
    el("scanAll66").hidden = !!tiles;
    if (!tiles) {
      note.textContent =
        "Tap the " + step[points.length] + " corner of the playing squares.";
      for (const [x, y] of points) {
        ctx.fillStyle = "#ffc85c";
        ctx.beginPath();
        ctx.arc(x, y, canvas.width / 70, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    const trans = homography(points);
    const n = tiles.filter((t) => t.piece === "?").length;
    note.textContent = n
      ? n + " possible pieces to label or clear."
      : "Check the labels and transfer the position.";
    const cell =
      Math.hypot(points[1][0] - points[0][0], points[1][1] - points[0][1]) / 8;
    for (let i = 0; i < 64; i++) {
      const [x, y] = trans(((i % 8) + 0.5) / 8, ((i >> 3) + 0.5) / 8),
        p = tiles[i].piece;
      if (p === ".") continue;
      ctx.beginPath();
      ctx.arc(x, y, p === "?" ? 0.12 * cell : 0.32 * cell, 0, Math.PI * 2);
      ctx.fillStyle = "#ffcf72";
      ctx.fill();
      ctx.strokeStyle = "#302416";
      ctx.stroke();
      if (p !== "?") {
        ctx.fillStyle = "#171717";
        ctx.font = 0.51 * cell + "px serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(glyphs[chars.indexOf(p)], x, y);
      }
    }
  }
  function scan() {
    try {
      if (
        !points.every(([a, b], i) => {
          const [c, d] = points[(i + 1) % 4],
            [e, f] = points[(i + 2) % 4];
          return (c - a) * (f - b) - (e - a) * (d - b) > 32;
        })
      )
        throw Error();
      tiles = detect(original.data, canvas.width, canvas.height, points);
      redraw();
    } catch {
      points = [];
      tiles = null;
      redraw();
      note.textContent =
        "Select the four corners clockwise, starting at top left.";
    }
  }
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    const ticket = ++request;
    canvas.hidden =
      labels.hidden =
      el("scanAll66").hidden =
      el("undoCorner66").hidden =
        true;
    points = [];
    tiles = null;
    original = null;
    if (
      !f.type.startsWith("image/") ||
      f.type === "image/svg+xml" ||
      f.size > 16000000
    ) {
      note.textContent = "Use a photo under 16 MB.";
      return;
    }
    let img;
    try {
      note.textContent = "Opening photo…";
      img = await createImageBitmap(f);
      if (ticket !== request) return;
      const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      if (Math.min(canvas.width, canvas.height) < 100) throw Error();
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      original = ctx.getImageData(0, 0, canvas.width, canvas.height);
      canvas.hidden = false;
      redraw();
    } catch {
      note.textContent =
        "Use a clear photo or screenshot with at least 100 pixels per side.";
    } finally {
      img?.close();
    }
  };
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect(),
      x = ((e.clientX - r.left) * canvas.width) / r.width,
      y = ((e.clientY - r.top) * canvas.height) / r.height;
    if (!tiles) {
      points.push([x, y]);
      if (points.length === 4) scan();
      else redraw();
      return;
    }
    const pos = homography(points);
    let nearest = 0,
      dist = Infinity;
    for (let i = 0; i < 64; i++) {
      const [a, b] = pos(((i % 8) + 0.5) / 8, ((i >> 3) + 0.5) / 8),
        delta = Math.hypot(x - a, y - b);
      if (delta < dist) {
        dist = delta;
        nearest = i;
      }
    }
    tiles[nearest].piece = ink;
    tiles[nearest].fixed = true;
    redraw();
  };
  el("scanAll66").onclick = () => {
    const { width: w, height: h } = canvas;
    points = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ];
    scan();
  };
  el("undoCorner66").onclick = () => {
    points.pop();
    tiles = null;
    redraw();
  };
  const palette = labels.querySelector(".box66");
  function select(p) {
    ink = p;
    for (const b of palette.children)
      b.setAttribute("aria-pressed", String(b.dataset.piece === p));
    el("emptyTile66").setAttribute("aria-pressed", String(p === "."));
  }
  for (let i = 0; i < 12; i++) {
    const b = document.createElement("button");
    b.dataset.piece = chars[i];
    b.append(window.academyPiece(i));
    b.onclick = () => select(chars[i]);
    b.setAttribute(
      "aria-label",
      (i < 6 ? "White " : "Black ") +
        ["king", "queen", "rook", "bishop", "knight", "pawn"][i % 6],
    );
    palette.append(b);
  }
  select(ink);
  el("emptyTile66").onclick = () => select(".");
  el("matchTile66").onclick = () => {
    const samples = tiles.filter((t) => t.fixed && t.piece !== ".");
    if (!samples.length) {
      note.textContent = "Label an example piece on the photo first.";
      return;
    }
    for (const t of tiles)
      if (!t.fixed && t.piece !== ".") {
        let best = 0.095;
        t.piece = "?";
        for (const s of samples) {
          const d = t.sig.reduce((v, x, i) => v + (x - s.sig[i]) ** 2, 0) / 324;
          if (d < best) {
            best = d;
            t.piece = s.piece;
          }
        }
      }
    redraw();
  };
  el("doneScan66").onclick = () => {
    if (tiles.some((t) => t.piece === "?")) {
      note.textContent = "Label or clear the remaining dots before continuing.";
      return;
    }
    const pieces = tiles.map((t) => t.piece);
    if (el("rotate66").checked) pieces.reverse();
    accept(pieces);
  };
}
