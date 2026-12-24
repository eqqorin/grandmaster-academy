(() => {
  const E = id => (globalThis.academyViews ?? document).getElementById(id);
  const board = window.academyBoardTheme;
  const defaults = {...board.defaults, coords:"on", palette:"standard"};
  let cfg = {...defaults, ...board.read()};
  if(cfg.piece==="royalStaunton")cfg.piece="royal3d";
  const chars = "♔♕♖♗♘♙♚♛♜♝♞♟",
    solid = "♚♛♜♝♞♟",
    outline = "♔♕♖♗♘♙",
    letters = "KQRBNP";
  let royalSerial=0;
  function royalPiece(ix){
    const ns="http://www.w3.org/2000/svg", svg=document.createElementNS(ns,"svg"), id="royalMetal"+(++royalSerial), black=ix>=6;
    svg.setAttribute("viewBox","0 0 48 52");svg.setAttribute("aria-hidden","true");svg.style.width="100%";svg.style.height="100%";
    const colors=black?["#9696a0","#303039","#08090e","#52525e"]:["#fff3bf","#d9a94d","#80501c","#f8d78a"];
    const shapes=["M22 9h4v7h7v4h-7v7h-4v-7h-7v-4h7z M14 27Q24 21 34 27L30 39H18Z","M9 19l8 7 7-14 7 14 8-7-6 20H15Z","M10 13h7v7h4v-7h6v7h4v-7h7v14l-6 5v7H16v-7l-6-5Z","M24 8Q39 22 30 30L29 39H19l-1-9Q9 22 24 8Z","M14 39Q13 30 23 23l-10 3-5-5 15-13 3 6Q39 18 34 39Z","M24 11a9 9 0 1 1 0 18 9 9 0 1 1 0-18 M19 28h10l4 11H15Z"];
    svg.innerHTML='<defs><linearGradient id="'+id+'"><stop stop-color="'+colors[2]+'"/><stop offset=".24" stop-color="'+colors[0]+'"/><stop offset=".46" stop-color="'+colors[1]+'"/><stop offset=".8" stop-color="'+colors[2]+'"/><stop offset="1" stop-color="'+colors[3]+'"/></linearGradient></defs><ellipse cx="24" cy="48" rx="19" ry="3" fill="#000" opacity=".35"/><g fill="url(#'+id+')" stroke="'+(black?'#a5a5ad':'#654018')+'" stroke-width=".85" stroke-linejoin="round"><path d="'+shapes[ix%6]+'"/><path d="M15 36h18l3 5H12Z"/><path d="M12 41h24l5 5v3H7v-3Z"/></g><path d="M12 45h24" stroke="'+colors[0]+'" opacity=".7" stroke-linecap="round"/>'+(ix%6===3?'<path d="M26 13l-7 11" stroke="'+colors[2]+'" stroke-width="2.5"/>':ix%6===4?'<circle cx="24" cy="19" r="1.5" fill="'+colors[2]+'"/>':'');
    return svg;
  }
  const royalSheet=new Image();
  // Process each piece once. Keep detached tiles, never live board nodes.
  const tiles = new Map();
  function renderedPiece(ix){
    if (!royalSheet.src) royalSheet.src="assets/Glossy%20Black%20and%20Gold%20Chess%20Set.png";
    const canvas=document.createElement("canvas");canvas.width=160;canvas.height=160;
    canvas.setAttribute("aria-hidden","true");
    canvas.style.cssText="position:absolute;left:2%;top:2%;width:96%;height:96%;max-width:96%;max-height:96%;display:block;pointer-events:none";
    const draw=()=>{
      const ctx=canvas.getContext("2d"), W=royalSheet.naturalWidth,H=royalSheet.naturalHeight;
      if(!ctx || !W || !H) throw Error("Piece unavailable");
      if(tiles.has(ix)) return ctx.drawImage(tiles.get(ix),0,0);
      const edges=[0,.195,.378,.52,.69,.845,1],col=[0,1,4,2,3,5][ix%6];
      const x=edges[col]*W,w=(edges[col+1]-edges[col])*W;
      const y=ix<6?H*.505:0,h=ix<6?H*.495:H*.505;
      const crop=document.createElement("canvas");crop.width=Math.ceil(w);crop.height=Math.ceil(h);
      const c=crop.getContext("2d");c.drawImage(royalSheet,x,y,w,h,0,0,crop.width,crop.height);
      const pixels=c.getImageData(0,0,crop.width,crop.height),a=pixels.data,C=crop.width,R=crop.height,seen=new Uint8Array(C*R);let largest=[];
      for(let i=0;i<C*R;i++){if(seen[i]||a[i*4+3]<80)continue;const q=[i];seen[i]=1;for(let j=0;j<q.length;j++){const p=q[j],u=p%C;for(const n of [u?p-1:-1,u<C-1?p+1:-1,p-C,p+C])if(n>=0&&n<C*R&&!seen[n]&&a[n*4+3]>=80){seen[n]=1;q.push(n);}}if(q.length>largest.length)largest=q;}
      const keep=new Uint8Array(C*R);for(const p of largest)keep[p]=1;
      for(let i=0;i<C*R;i++)if(!keep[i] || (ix<6 && ix%6!==0 && Math.floor(i/C)<R*.045))a[i*4+3]=0;
      c.putImageData(pixels,0,0);
      const scale=Math.min(158/w,158/h);
      const tile=document.createElement("canvas");
      tile.width=tile.height=160;
      tile.getContext("2d").drawImage(crop,0,0,crop.width,crop.height,(160-w*scale)/2,158-h*scale,w*scale,h*scale);
      tiles.set(ix,tile);
      ctx.drawImage(tile,0,0);
    };
    const fallback=()=>canvas.replaceWith(royalPiece(ix));
    const paintTile=()=>{
      try { draw(); } catch { fallback(); }
    };
    if(royalSheet.complete && !royalSheet.naturalWidth) return royalPiece(ix);
    if(royalSheet.complete) {
      try { draw(); } catch { return royalPiece(ix); }
    } else {
      royalSheet.addEventListener("load",()=>{royalSheet.removeEventListener("error",fallback);paintTile();},{once:true});
      royalSheet.addEventListener("error",fallback,{once:true});
    }
    return canvas;
  }
  // Keep the full coordinate text for accessibility and the move handlers.
  // Place its rank and file separately so neither sits underneath a piece.
  function labelEdges(label) {
    const cell = label.parentElement;
    if (!cell || !cell.matches(":nth-child(8n+1),:nth-child(n+57)")) return;
    const square = cell.dataset.square || label.textContent;
    if (!/^[a-h][1-8]$/.test(square)) return;
    label.dataset.letter = square[0];
    label.dataset.number = square[1];
  }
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
    if(cfg.piece==="royal3d"){if(span.dataset.vector!=="rendered"+ix){span.dataset.vector="rendered"+ix;span.style.filter="none";span.style.position="absolute";span.style.inset="0";span.style.width="100%";span.style.height="100%";span.style.pointerEvents="none";span.replaceChildren(renderedPiece(ix));}return;}
    span.style.position="";span.style.inset="";span.style.width="";span.style.height="";span.style.pointerEvents="";
    if(cfg.piece==="royalStaunton"){if(span.dataset.vector!=="royal"+ix){span.dataset.vector="royal"+ix;span.style.filter="none";span.replaceChildren(royalPiece(ix));}return;}
    if (
      Object.hasOwn(window.academyFamilies,cfg.piece) ||
      cfg.piece === "sculpt93" ||
      cfg.piece === "etched" ||
      cfg.piece === "vector" ||
      cfg.piece === "heritage" ||
      cfg.piece === "vector2"
    ) {
      let key = cfg.piece + ix;
      if (span.dataset.vector !== key) {
        span.dataset.vector = key;
        span.style.filter =
          cfg.piece === "etched" ? "drop-shadow(1px 2px 0 #b08a43)" : "none";
        span.replaceChildren(window.academyPiece(ix, cfg.piece === "vector2", cfg.piece === "heritage"));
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
    if (span.textContent !== v) {
      if (span.firstChild?.nodeType === 3 && span.childNodes.length === 1) span.firstChild.data = v;
      else span.textContent = v;
    }
    span.style.fontWeight = cfg.piece === "letters" ? "700" : "400";
  }
  function edges(board) {
    if (board.id === "board88" || board.id === "reviewBoard" || board.closest("#vision")) return;
    board.querySelectorAll(".sq:nth-child(8n+1) .coord, .sq:nth-child(n+57) .coord")
      .forEach(labelEdges);
  }
  function all() {
    (globalThis.academyViews ?? document).querySelectorAll(".board").forEach(edges);
    (globalThis.academyViews ?? document).querySelectorAll(".board .sq").forEach(paint);
  }
  window.academyPaintBoard = () => (globalThis.academyViews ?? document).querySelectorAll("#variants .board .sq").forEach(paint);
  // The normal vector set remains visible until the whole atlas has decoded.
  const sculpt = new Image();
  sculpt.onload=()=>document.body.classList.add("sculptReady93");
  function apply(save = true) {
    if(cfg.piece==="sculpt93" && !sculpt.src)sculpt.src="assets/sculpt93.webp";
    const colors = board.apply(cfg);
    let pal =
      cfg.palette === "gold"
        ? ["#f5ce75", "#202124"]
        : cfg.palette === "contrast"
          ? ["#ffffff", "#000000"]
          : ["#fff9e9", "#17191d"];
    document.documentElement.style.setProperty("--whitepiece", pal[0]);
    document.documentElement.style.setProperty("--blackpiece", pal[1]);
    document.body.dataset.coords = cfg.coords;
    document.body.dataset.pieceStyle=cfg.piece;
    E("themeChoice").value = cfg.theme;
    E("pieceChoice").value = cfg.piece;
    E("lightChoice").value = colors[0];
    E("darkChoice").value = colors[1];
    E("coordChoice").value = cfg.coords;
    E("paletteChoice").value = cfg.palette;
    all();
    window.refreshGround233?.();
    if (!save) return;
    try {
      localStorage.setItem(board.key, JSON.stringify(cfg));
      window.dispatchEvent(new Event("save85"));
      E("appearanceStatus").textContent = "Appearance saved on this device.";
    } catch {
      E("appearanceStatus").textContent =
        "Appearance applied; browser storage unavailable.";
    }
  }
  window.saveAppearance233 = patch => {
    Object.assign(cfg,patch);
    if(Object.keys(patch).every(k=>k==="audio")){
      try{localStorage.setItem(board.key,JSON.stringify(cfg));window.dispatchEvent(new Event("save85"))}catch{}
    } else apply();
  };
  for(const [key,[name]] of Object.entries(board.curated).reverse())
    E("themeChoice").prepend(new Option(name,key));
  E("pieceChoice").add(new Option("Royal Staunton 3D","royal3d"));
  E("pieceChoice").add(new Option("Royal Staunton — Gold & Obsidian","royalStaunton"));
  for(const [key,name] of Object.entries(window.academyFamilies)) E("pieceChoice").add(new Option(name+" · 2D",key));
  for(const [key,name] of Object.entries(window.academyStudioSets||{}).reverse()){
    const select=E("pieceChoice");
    const option=select.querySelector('option[value="'+key+'"]');
    option.textContent=name;
    select.prepend(option);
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
      if (k === "theme") cfg.boardChoice = "player";
      apply();
    };
  for (const id of ["lightChoice", "darkChoice"])
    E(id).oninput = () => {
      cfg.light = E("lightChoice").value;
      cfg.dark = E("darkChoice").value;
      cfg.theme = "custom";
      cfg.boardChoice = "player";
      apply();
    };
  E("appearanceReset").onclick = () => {
    cfg = { ...defaults, audio:cfg.audio };
    apply();
  };
  // The custom editor keeps a piece slot in every square. Reuse the cached
  // artwork on rapid edits, including when a square is emptied and refilled.
  const setup = E("customSetupBoard119");
  if (setup) setup.paintSetupPiece = (cell, slot, ix) => {
    slot.dataset.original = String(ix);
    if (cfg.piece === "royal3d" && tiles.has(ix) && slot.firstChild instanceof HTMLCanvasElement) {
      const ctx = slot.firstChild.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, 160, 160);
        ctx.drawImage(tiles.get(ix), 0, 0);
        slot.dataset.vector = "rendered" + ix;
        return;
      }
    }
    paint(cell);
  };
  for (let b of (globalThis.academyViews ?? document).querySelectorAll(".board"))
    new MutationObserver(records => {
      if (b === setup) {
        if (records.some(r => r.target === b)) edges(b);
        return;
      }
      if (b.id !== "liveBoard" && b.id !== "aboard") {
        if (records.some(r => r.target === b)) edges(b);
        b.querySelectorAll(".sq").forEach(paint);
        return;
      }
      // Live and practice boards keep their 64 buttons. Repaint only squares with a new
      // piece glyph, ignoring our own SVG, canvas and label mutations.
      const changed = new Set();
      for (const record of records) {
        if (record.target.parentNode !== b) continue;
        for (const node of record.addedNodes) {
          if (node.nodeType === 3 && node.textContent) changed.add(record.target);
          else if (node.className === "coord") labelEdges(node);
        }
      }
      changed.forEach(paint);
    }).observe(b, { childList: true, subtree: true });
  window.academySound?.attachControls?.();
  apply(false);
})();
