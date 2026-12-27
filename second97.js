import './gm-stockfish.js';
import {
  color, opposite, ideas, fears, position, finishedGame, pointOfInterest,
  linkFor, readLink, combine, reveal, pendingPlans,
} from "./second97-core.js?v=97";
import {Chess} from "./assets/chess.mjs";

const el = id => (globalThis.academyViews ?? document).getElementById(id);
const root = el("second97");
const key = "gm97:second:" + (window.academyLocalProfile || "guest");
const names = {k:"king",q:"queen",r:"rook",b:"bishop",n:"knight",p:"pawn"};
let engine, timer, current;
const add = (parent, tag, value = "", cls = "") => {
  const node = document.createElement(tag);
  node.textContent = value;
  if (cls) node.className = cls;
  parent.append(node);
  return node;
};
function button(parent, name, fn, primary = false) {
  const b = add(parent, "button", name, primary ? "primary" : "");
  b.type = "button";
  b.onclick = () => { if (!window.inMatch) fn(); };
  return b;
}
function line(parent) { return add(parent, "div", "", "sc-line"); }
function field(parent, text, options) {
  const label = add(parent, "label", text);
  const select = add(label, "select");
  for (const [value,name] of options) select.add(new Option(name, String(value)));
  return select;
}
function stop() {
  clearTimeout(timer);
  engine?.terminate();
  engine = null;
}
function saved() {
  try { return pendingPlans(JSON.parse(localStorage.getItem(key))); }
  catch { return []; }
}
function remember(s) {
  const items = saved().filter(r=>r.data[1] !== s[1]);
  items.unshift({data:s,until:Date.now()+7*86400000});
  try {
    localStorage.setItem(key, JSON.stringify(items.slice(0,24)));
    return saved()[0]?.data[1] === s[1];
  } catch { return false; }
}
function id() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, b => b.toString(16).padStart(2,"0")).join("");
}
function copyButton(box, text, data) {
  const control = button(box, text, async () => {
    const link = linkFor(location.href, data);
    try {
      await navigator.clipboard.writeText(link);
      feedback.textContent = "Link copied. Send it to your partner.";
      fallback?.remove();
    } catch {
      feedback.textContent = "Select and copy this link.";
      if (!fallback || !fallback.isConnected) {
        fallback = add(box,"textarea");
        fallback.readOnly = true;
        fallback.setAttribute("aria-label", text);
      }
      fallback.value = link;
      fallback.select();
    }
  }, true);
  const feedback = add(box,"small");
  feedback.setAttribute("role","status");
  let fallback;
  return control;
}
function pastedReply(box, challenge) {
  const panel = add(box,"details");
  add(panel,"summary","Paste a reply link");
  const entry = add(panel,"input");
  entry.placeholder = "Reply link";
  entry.setAttribute("aria-label","Second Chance reply link");
  entry.maxLength = 1024;
  button(panel, "Compare plans", () => {
    try {
      const reply = readLink(entry.value.trim());
      const original = challenge || saved().find(r => r.data[1] === reply[1])?.data;
      if (!original || reply[0] !== "reply") throw Error();
      openMessage(reveal(original,reply));
    } catch { feedback.textContent = "Use a matching reply on the browser and profile that made the invitation."; }
  });
  const feedback = add(panel,"small");
  feedback.setAttribute("role","status");
}
function frame() {
  stop();
  root.replaceChildren();
  const head = add(root,"div","","sc-head");
  add(head,"h2","Second Chance");
  button(head,"My games",()=>page("journal84"));
}
function empty(error, reply) {
  current = null;
  frame();
  const box = add(root,"div","","panel sc-panel");
  add(box,"p",error || "Choose a completed match in My games or open a turning point after Game Review.");
  if (reply) {
    copyButton(box,"Copy reply link",reply);
    add(box,"small","In the original tab, open Second Chance and paste the link below.");
  }
  pastedReply(box);
}

function draw(target, game, view, choose, from, selected) {
  target.replaceChildren();
  const options = choose && from ? game.moves({square:from, verbose:true}) : [];
  for (let i=0; i<64; i++) {
    const j = view === "b" ? 63-i : i;
    const sq = "abcdefgh"[j%8] + (8-Math.floor(j/8));
    const piece = game.get(sq);
    const dark = (i%8 + Math.floor(i/8)) % 2;
    const tile = add(target, choose ? "button" : "span", "", "sq "+(dark ? "dark" : "light"));
    const label = sq + (piece ? " "+color(piece.color)+" "+names[piece.type] : " empty");
    tile.dataset.square=sq;
    if (piece) {
      tile.classList.add(piece.color==="w"?"white":"black");
      const ix = "kqrbnp".indexOf(piece.type) + (piece.color==="b"?6:0);
      const holder = add(tile,"span","","piece-custom");
      holder.dataset.original = String(ix);
      holder.append(window.academyPiece(ix));
    }
    if (choose) tile.setAttribute("aria-pressed",String(sq===from));
    if (sq===from || [selected?.from,selected?.to].includes(sq)) tile.classList.add("sc-mark");
    if (options.some(move=>move.to===sq)) tile.classList.add("legal");
    tile.setAttribute("aria-label",label);
    if (choose) {
      tile.type = "button";
      tile.onclick = e => {
        if (window.inMatch) return;
        choose(sq);
        if (!e.detail) target.children[i]?.focus({preventScroll:true});
      };
    }
    const edge = add(tile,"span",sq,"coord");
    if (i%8===0 || i>=56) {
      edge.dataset.letter=sq[0];
      edge.dataset.number=sq[1];
    }
  }
}
function replay(box, game, firstSide) {
  const group = add(box,"div","","sc-block");
  add(group,"h3","Play it out");
  add(group,"small","Unrated practice against Stockfish");
  const actions = line(group);
  for (const side of [firstSide, opposite(firstSide)]) {
    button(actions,"Play as "+color(side),()=>{
      if (!window.arena85) { status.textContent = "Practice is still loading. Try again."; return; }
      stop();
      // arena85 checks for an unfinished practice game before replacing it.
      window.arena85(game.fen(),game.turn());
      if (el("arena").classList.contains("hidden")) return;
      const back = button(el("engineinfo").parentElement,"Back to Second Chance",()=>page("second97"));
      back.id = "returnSecond97";
      el("engineinfo").after(back);
      if (side !== game.turn()) {
        const select = el("aside");
        select.value = side;
        select.dispatchEvent(new Event("change"));
      }
    });
  }
  const status = add(group,"small");
  status.setAttribute("role","status");
}
function stockfish(box, game, answers, inspect) {
  const out = add(box,"div","","sc-block");
  add(out,"h3","Stockfish 19 Lite comparison");
  const status = add(out,"p","Loading Stockfish 19 Lite…");
  status.setAttribute("role","status");
  const run = () => {
    if (window.inMatch || !out.isConnected) return;
    stop();
    retry.hidden = true;
    status.textContent = "Loading Stockfish 19 Lite…";
    let w, identified=false, configured=false, searching=false;
    const fail = (timedOut=false) => {
      if (w && engine !== w) return;
      stop();
      retry.hidden = false;
      status.textContent = (timedOut ? "Stockfish timed out." : "Stockfish 19 Lite unavailable.") + " Your plans are still here.";
    };
    try {
      w = engine = gmStockfish.open(new URL("./assets/sf19/stockfish-19-lite-single.js", import.meta.url));
      timer = setTimeout(()=>fail(true),60000);
      w.onerror = w.onmessageerror = () => fail();
      w.onmessage = e => {
        if (engine !== w) return;
        if (window.inMatch || !out.isConnected) return stop();
        const text = String(e.data).trim();
        if (text.startsWith("id name ")) {
          if (text !== "id name Stockfish 19 Lite WASM") return fail();
          identified = true;
          return;
        }
        if (text === "uciok") {
          if (!identified || configured) return fail();
          configured = true;
          w.postMessage("isready");
          return;
        }
        if (text === "readyok") {
          if (!configured || searching) return fail();
          searching = true;
          clearTimeout(timer);
          timer = setTimeout(()=>fail(true),60000);
          status.textContent = "Checking the position…";
          w.postMessage("position fen "+game.fen());
          w.postMessage("go depth 12");
          return;
        }
        if (searching && text.startsWith("bestmove ")) {
          const move = game.moves({verbose:true}).find(m => m.lan === text.split(/\s+/)[1]);
          if (!move) return fail();
          stop();
          const matches = answers.filter(a=>a[1]===move.lan).map(a=>a[0]);
          status.textContent = "Depth 12 · "+(matches.length ? "Matched by "+matches.join(" and ")+".":"A different move came out on top.");
          button(out, "Show "+move.san, ()=>inspect(move.lan));
        }
      };
      w.postMessage("uci");
    } catch { fail(); }
  };
  const retry = button(out,"Retry engine",run);
  run();
}

function render() {
  frame();
  const state = current;
  const {token, rows, point, stage, own, guest} = state;
  const [, ,fen,host,played] = token;
  const game = position(fen);
  const turn = game.turn(), side = stage === "respond" ? opposite(host) : host;
  const moves = game.moves({verbose:true});
  const san = lan => moves.find(m=>m.lan===lan).san;
  const grid = add(root,"div","","sc-grid");
  const boardPanel = add(grid,"div","","panel sc-board-panel");
  const title = add(boardPanel,"div","","sc-head");
  const number = fen.split(" ")[5];
  const label = "Move "+number+" · "+color(turn)+" to move";
  const heading = add(title,"strong",label);
  const board = add(boardPanel,"div","","board");
  board.setAttribute("role","group");
  board.setAttribute("aria-label","Second Chance chessboard");
  const decisions = add(grid,"div","","panel sc-panel");
  let view = side;
  let redraw = () => draw(board,game,view);
  button(title,"Flip",()=>{view=opposite(view);redraw();});
  redraw();
  if (stage==="choose" || stage==="respond") {
    if (rows) {
      const moment = field(boardPanel,"Position before",rows.map((row,i)=>[
        i,row.fen.split(" ")[5]+(row.side==="w"?". ":"… ")+row.san+
        (row===point ? (point.loss>=0.65?" · Turning point":" · Selected move") : "")
      ]));
      moment.value = rows.indexOf(state.row);
      moment.onchange = () => {
        const row = rows[Number(moment.value)];
        if (row) begin(rows,host,row,point);
      };
    }
    add(decisions,"small","YOUR PERSPECTIVE · "+color(side).toUpperCase(),"sc-eyebrow");
    add(decisions,"h3",side===turn ? "What would you play?" : "What move do you expect from "+color(turn)+"?");
    const choice = field(decisions,"Choose on the board or from the list",[
      ["","Select a move"],...moves.map(m=>[m.lan,m.san])
    ]);
    const indices = items => [["","Select one"],...items.map((item,i)=>[i,item])];
    const idea = field(decisions,"Your plan as "+color(side),indices(ideas));
    const fear = field(decisions,"Your biggest concern",indices(fears));
    const prompt = add(decisions,"small","","sc-hint");
    prompt.setAttribute("role","status");
    let from = "";
    const choose = sq => {
      const legal = moves.filter(m=>m.from===from && m.to===sq);
      prompt.textContent="";
      if (legal.length===1) {
        choice.value=legal[0].lan;
        from="";
      } else if (legal.length>1) {
        prompt.textContent="Choose the promotion piece from the move list.";
        choice.value="";
        from="";
        choice.focus();
      } else {
        from = sq===from || game.get(sq)?.color!==turn ? "" : sq;
        choice.value="";
      }
      redraw();
    };
    redraw = ()=>draw(board,game,view,choose,from,moves.find(m=>m.lan===choice.value));
    choice.onchange = ()=>{from="";redraw();};
    redraw();
    function lock(next) {
      const missing = [choice,idea,fear].find(s=>s.value==="");
      if (missing) {
        prompt.textContent = "Choose a move, plan and concern first.";
        missing.focus();
        return;
      }
      const plan = [choice.value,Number(idea.value),Number(fear.value)];
      if (next==="invite") {
        state.saved = remember(combine(token,plan));
      }
      state.own = plan;
      state.stage = next;
      render();
    }
    if (stage==="respond") {
      add(decisions,"small","Your reply shares your choices with anyone who has the reply link.");
      button(decisions,"Lock in my reply",()=>lock("return"),true);
    } else {
      button(decisions,"Lock in & invite",()=>lock("invite"),true);
      button(decisions,"Compare solo",()=>lock("solo"));
      add(decisions,"small","Invites share just this position, color and played move. Your plan stays on this device until you share the recap.");
      pastedReply(decisions);
    }
    return;
  }
  if (stage==="invite") {
    add(decisions,"h3","Your plan is locked");
    add(decisions,"p","Send the challenge, then open the reply in this browser and profile. Both plans appear together in the recap.");
    add(decisions,"small",state.saved ? "This device remembers your latest 24 invitations for up to seven days." :
      "Storage is unavailable. Keep this tab open and paste the reply here.");
    copyButton(decisions,"Copy challenge link",token);
    pastedReply(decisions,combine(token,own));
    button(decisions,"Compare solo while waiting",()=>{state.stage="solo";render();});
    return;
  }
  if (stage==="return") {
    add(decisions,"h3","Your reply is ready");
    add(decisions,"p","Send this reply to the player who invited you. They can send back the recap so you can see both plans.");
    copyButton(decisions,"Copy reply link",["reply",token[1],own]);
    return;
  }
  function inspect(lan) {
    const after = position(fen);
    const selected = lan ? after.move(lan) : null;
    heading.textContent = selected ? number+(turn==="w"?". ":"… ")+selected.san+" · "+
      (after.isCheckmate()?"Checkmate":after.isDraw()?"Draw":color(after.turn())+" to move") : label;
    redraw=()=>draw(board,after,view,null,"",selected);
    redraw();
  }
  button(boardPanel,"Starting position",()=>inspect(null));
  add(decisions,"h3",guest?"What each side saw":"Your decision");
  const answers = [];
  for (const [who,plan] of [[host,own],[opposite(host),guest]]) {
    if (!plan) continue;
    const [move,intent,worry] = plan;
    const item = add(decisions,"div","","sc-choice");
    const top = line(item);
    add(top,"strong",color(who));
    button(top,(who===turn ? "Choice " : "Predicted ")+san(move),()=>inspect(move));
    add(item,"span",ideas[intent]+" · "+(worry === fears.length-1 ? fears[worry] : "Worried about "+fears[worry].toLowerCase()));
    answers.push([color(who),move]);
  }
  button(decisions,"Played in the game · "+san(played),()=>inspect(played));
  stockfish(decisions,game,answers,inspect);
  replay(decisions,game,host);
  if (guest) {
    add(decisions,"small","Shared recaps include both plans and the position. The links do not verify identity.");
    copyButton(decisions,"Copy recap link",token);
  } else {
    if (state.saved !== undefined) {
      button(decisions,"Return to invitation",()=>{state.stage="invite";render();});
    } else {
      button(decisions,"Invite a partner",()=>{
        state.saved=remember(combine(token,own));
        state.stage="invite";render();
      });
    }
  }
  if (rows) button(decisions,"Choose another moment",()=>begin(rows,host,state.row,point));
}

function begin(rows, side, row, point) {
  if (window.inMatch) return;
  try {
    position(row.fen);
    current = {token:["invite",id(),row.fen,side,row.played], rows, row, point, stage:"choose"};
    page("second97");
  } catch {
    current=null;
    page("second97");
    empty("This position cannot be replayed. Choose another finished game.");
  }
}
window.openSecond97 = (pgn,side) => {
  if (window.inMatch) return;
  try {
    const rows=finishedGame(pgn,side),point=pointOfInterest(rows,side);
    begin(rows,side,point,point);
  } catch {
    current=null;
    page("second97");
    empty("Open a completed game with at least one move and a recorded result.");
  }
};
window.addEventListener("completed68",({detail:{game,actions}})=>{
  if (!game?.moves?.length || !["1-0","0-1","1/2-1/2"].includes(game.result) ||
      !["w","b"].includes(game.side) || game.waiting || game.aborted || !actions) return;
  const start = () => {
    const chess = new Chess();
    try {
      for (const u of game.moves) chess.move(u);
      chess.setHeader("Result",game.result);
      window.openSecond97(chess.pgn(),game.side);
    } catch { page("journal84"); }
  };
  if (!actions.querySelector("[data-second97]")) button(actions,"Second Chance",start).dataset.second97="1";
  const dialog = el("mateResult");
  if (dialog?.querySelector("#rematchNote") && !dialog.querySelector("[data-second97]")) {
    const invite = button(dialog,"Second Chance",()=>{
      dialog.close();dialog.remove();start();
    });
    invite.dataset.second97="1";
    invite.className="resultLink";
    dialog.querySelector(".reviewAction")?.after(invite);
  }
});
window.addEventListener("reviewCardsChanged", ({detail})=>{
  const rows=detail?.all,side=el("trainingSide").value;
  if (!rows?.length || !["1-0","0-1","1/2-1/2"].includes(el("trainingSide").dataset.result)) return;
  const point=pointOfInterest(rows,side);
  queueMicrotask(()=>{
    const parent=el("turn85");
    parent.querySelector("[data-second97]")?.remove();
    parent.hidden=false;
    button(parent,"Second Chance",()=>begin(rows,side,point,point)).dataset.second97="1";
  });
});
function openMessage(token) {
  if (window.inMatch) return;
  if (token[0]==="reply") {
    const found=saved().find(r=>r.data[1]===token[1]);
    if (!found) {
      current=null;
      page("second97");
      empty("The original plan is on the inviting player's device and profile. Open this reply there within seven days.",token);
      return;
    }
    token=reveal(found.data,token);
  }
  current = token[0]==="recap"
    ? {token,stage:"recap",own:token[5],guest:token[6]}
    : {token,stage:"respond"};
  page("second97");
}
window.addEventListener("visit",({detail})=>{
  stop();
  el("returnSecond97")?.remove();
  if (detail==="second97" && !window.inMatch) current ? render() : empty();
});
window.addEventListener("liveStart",stop);
function receive() {
  if (window.inMatch || location.search!=="?go=second97" || !location.hash.startsWith("#sc97=")) return;
  try { openMessage(readLink(location.href)); }
  catch {
    current=null;
    page("second97");
    empty("This challenge link is invalid. Ask the sender for a new link.");
  }
}
window.addEventListener("hashchange",receive);
receive();
