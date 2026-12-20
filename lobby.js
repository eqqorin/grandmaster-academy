// A position preview in the lobby is independent of the match and its move handlers.
import { Chess } from "./assets/chess.mjs";
const el = id => document.getElementById(id);
function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
const wide = matchMedia("(min-width: 981px)");
let flipped = false;
function preview() {
  const board = el("preview79");
  if (!wide.matches || el("online").classList.contains("hidden") || el("lobby").hidden) return;
  if (board.dataset.orientation === String(flipped)) return;
  const g = new Chess(), tiles = document.createDocumentFragment();
  for (let i=0; i<64; i++) {
    const j = flipped ? 63-i : i;
    const file = "abcdefgh"[j%8], rank = 8-(j>>3);
    const piece = g.get(file+rank);
    const tile = node("span", "", "sq "+((i%8+(i>>3))%2 ? "dark" : "light"));
    tile.dataset.square = file+rank;
    if (piece) {
      const glyphs = piece.color === "w" ? "♔♕♖♗♘♙" : "♚♛♜♝♞♟";
      tile.classList.add(piece.color==="w" ? "white" : "black");
      tile.append(glyphs["kqrbnp".indexOf(piece.type)]);
    }
    if (i%8===0 || i>=56) tile.append(node("span",(i%8===0?rank:"")+(i>=56?file:""),"coord"));
    tiles.append(tile);
  }
  board.replaceChildren(tiles);
  board.dataset.orientation = String(flipped);
  board.setAttribute("aria-label","Starting position, "+(flipped?"Black":"White")+" at the bottom");
}
el("flip79").onclick = () => { flipped=!flipped; preview(); };
wide.addEventListener("change", preview);
window.addEventListener("visit",e=>{ if (e.detail==="online") queueMicrotask(preview); });
el("avatar79").append(window.academyPiece(1));

export function showPlayer({name,rating,stats}, signed) {
  preview();
  el("identity").textContent = name ? name+" · "+rating+" Elo" : signed ? "Choose your player name" : "Guest";
  const record = el("record79");
  record.replaceChildren();
  for (const [count,word] of [[stats.wins,"win"],[stats.draws,"draw"],[stats.games-stats.wins-stats.draws,"loss"]]) {
    const label = word+(count===1?"":word==="loss"?"es":"s");
    record.append(node("span",count+" "+label));
  }
}
export function showLeaders(data, open) {
  const list = el("leaders"), period = data.period || "all";
  const labels = [];
  list.replaceChildren();
  for (const [index,row] of data.leaders.entries()) {
    const rank = index+1, li = node("li"), player = node("button",row.handle);
    const mine = row.mine || row.handle === data.name;
    if (mine) {
      player.append(node("small","You","self79"));
      li.className="mine79";
    }
    player.onclick = () => open(row.handle);
    const num = node("span",rank,"place79");
    if (rank <= 10) {
      num.title = ["The Immortal","Grand Elite","Royal Master"][index] || "Ascendant";
      num.setAttribute("aria-label","Rank "+rank+" · "+num.title);
    }
    const country = node("span",null,"country79");
    labels.push([country,row.handle]);
    const score = period==="all"?row.rating+" Elo":row.points+(row.points===1?" pt":" pts");
    const played = row.played+(row.played===1?" game":" games");
    const cell = node("strong",score);
    cell.title = played+" · "+(period==="all"?row.points+" points":row.rating+" Elo");
    li.append(num,player,country,node("small",played),cell);
    list.append(li);
  }
  const empty = !data.leaders.length;
  if (empty) list.append(node("li","No rated games in this period.","empty79"));
  el("metric79").textContent = empty ? "" : period==="all" ? "Ranked by overall rating" :
    period==="day" ? "Points since 00:00 UTC" : "Points since Monday at 00:00 UTC";
  window.academyFlags?.(data.leaders.map(row=>row.handle)).then(flags=>{
    for (const [slot,name] of labels) if (flags[name]) {
      slot.textContent = window.academyFlag(flags[name]);
      slot.title = flags[name];
    }
  });
}
export function showHistory(history, open) {
  const list=el("gamesList"), more=el("history79");
  const fmt=new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric"});
  list.replaceChildren();
  for (const game of history) {
    const row = node("button");
    const result = game.result==="1/2-1/2" ? "Draw" :
      game.result==="1-0" || game.result==="0-1" ? (game.white === (game.result==="1-0") ? "Win" : "Loss") : "Ended";
    const date = new Date(game.stamp);
    const stamp = node("time",fmt.format(date));
    stamp.dateTime = date.toISOString();
    stamp.title = date.toLocaleString();
    row.append(node("b",result,"outcome79 "+result),node("span",game.white?"White":"Black"),
      node("small",game.reason),stamp);
    row.title = "Open game · "+game.result;
    row.onclick = () => open(game.id);
    list.append(row);
  }
  if (!history.length) list.append(node("p","Your online results will appear here.","empty79"));
  more.hidden=history.length<=5;
  function expand(full) {
    more.setAttribute("aria-expanded",String(full));
    more.textContent=full?"Show fewer":"Show all";
    for (const row of list.querySelectorAll("button:nth-child(n+6)")) row.hidden=!full;
  }
  more.onclick=()=>expand(more.getAttribute("aria-expanded")!=="true");
  expand(false);
}
