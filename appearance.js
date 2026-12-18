(() => {
  const E = (id) => document.getElementById(id),
    key = "gm-appearance",
    themes = {
      obsidian: ["#d5c8df","#393044"],
      imperial: ["#f3db9e","#80603a"],
      aurora: ["#dcf6ed", "#37706b"],
      classic: ["#e7d5b1", "#91734f"],
      forest: ["#eeeed2", "#769656"],
      ocean: ["#dce8ef", "#547a99"],
      slate: ["#d9dce1", "#737c8b"],
      royal: ["#e9ddf4", "#82649e"],
    },
    defaults = {
      theme: "classic",
      piece: "vector",
      light: "#e7d5b1",
      dark: "#91734f",
      coords: "on",
      palette: "standard",
    };
  let cfg = { ...defaults };
  try {
    Object.assign(cfg, JSON.parse(localStorage.getItem(key) || "{}"));
  } catch {}
  const chars = "♔♕♖♗♘♙♚♛♜♝♞♟",
    solid = "♚♛♜♝♞♟",
    outline = "♔♕♖♗♘♙",
    letters = "KQRBNP";
  function paint(b) {
    let span = b.querySelector(".piece-custom");
    if (!span) {
      let node = [...b.childNodes].find(
        (n) =>
          n.nodeType === 3 &&
          chars.includes(n.textContent.trim().replace(/\uFE0E/g, "")) &&
          n.textContent.trim(),
      );
      if (!node) return;
      let ix = chars.indexOf(node.textContent.trim().replace(/\uFE0E/g, ""));
      if (ix < 0) return;
      span = document.createElement("span");
      span.className = "piece-custom";
      span.dataset.original = String(ix);
      node.replaceWith(span);
    }
    let ix = Number(span.dataset.original);
    if (
      cfg.piece === "etched" ||
      cfg.piece === "vector" ||
      cfg.piece === "vector2"
    ) {
      let key = cfg.piece + ix;
      if (span.dataset.vector !== key) {
        span.dataset.vector = key;
        span.style.filter =
          cfg.piece === "etched" ? "drop-shadow(1px 2px 0 #b08a43)" : "none";
        span.replaceChildren(window.academyPiece(ix, cfg.piece === "vector2"));
      }
      return;
    }
    span.style.filter = "none";
    delete span.dataset.vector;
    let v =
      cfg.piece === "solid"
        ? solid[ix % 6]
        : cfg.piece === "outline"
          ? outline[ix % 6]
          : cfg.piece === "letters"
            ? letters[ix % 6]
            : chars[ix];
    v = v.replace(/♟/g, "♟\uFE0E");
    if (span.textContent !== v) span.textContent = v;
    span.style.fontWeight = cfg.piece === "letters" ? "700" : "400";
  }
  function all() {
    document.querySelectorAll(".board .sq").forEach(paint);
  }
  function apply() {
    let colors = themes[cfg.theme] || [cfg.light, cfg.dark];
    document.documentElement.style.setProperty("--light", colors[0]);
    document.documentElement.style.setProperty("--dark", colors[1]);
    let pal =
      cfg.palette === "gold"
        ? ["#f5ce75", "#202124"]
        : cfg.palette === "contrast"
          ? ["#ffffff", "#000000"]
          : ["#fff9e9", "#17191d"];
    document.documentElement.style.setProperty("--whitepiece", pal[0]);
    document.documentElement.style.setProperty("--blackpiece", pal[1]);
    document.body.dataset.coords = cfg.coords;
    E("themeChoice").value = cfg.theme;
    E("pieceChoice").value = cfg.piece;
    E("lightChoice").value = colors[0];
    E("darkChoice").value = colors[1];
    E("coordChoice").value = cfg.coords;
    E("paletteChoice").value = cfg.palette;
    all();
    try {
      localStorage.setItem(key, JSON.stringify(cfg));
      E("appearanceStatus").textContent = "Appearance saved on this device.";
    } catch {
      E("appearanceStatus").textContent =
        "Appearance applied; browser storage unavailable.";
    }
  }
  let p = E("appearancePreview");
  let rows = ["♜♞♝♛♚♝♞♜", "♟♟♟♟♟♟♟♟", "", "", "", "", "♙♙♙♙♙♙♙♙", "♖♘♗♕♔♗♘♖"];
  for (let i = 0; i < 64; i++) {
    let r = i >> 3,
      c = i % 8,
      b = document.createElement("div");
    b.className =
      "sq " +
      ((r + c) % 2 ? "dark" : "light") +
      " " +
      (r < 2 ? "black" : "white");
    b.textContent = rows[r][c] || "";
    let label = document.createElement("span");
    label.className = "coord";
    label.textContent = "abcdefgh"[c] + (8 - r);
    b.append(label);
    p.append(b);
  }
  for (let [id, k] of [
    ["themeChoice", "theme"],
    ["pieceChoice", "piece"],
    ["coordChoice", "coords"],
    ["paletteChoice", "palette"],
  ])
    E(id).onchange = () => {
      cfg[k] = E(id).value;
      apply();
    };
  for (let [id, k] of [
    ["lightChoice", "light"],
    ["darkChoice", "dark"],
  ])
    E(id).oninput = () => {
      let colors = themes[cfg.theme] || [cfg.light, cfg.dark];
      cfg.light = colors[0];
      cfg.dark = colors[1];
      cfg.theme = "custom";
      cfg[k] = E(id).value;
      apply();
    };
  E("appearanceReset").onclick = () => {
    cfg = { ...defaults };
    apply();
  };
  for (let b of document.querySelectorAll(".board"))
    new MutationObserver(() => {
      b.querySelectorAll(".sq").forEach(paint);
    }).observe(b, { childList: true, subtree: true });
  apply();
})();
