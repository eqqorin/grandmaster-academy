import { Chess } from "./assets/chess.mjs";

const $ = id => document.getElementById(id);
const status = message => $("status").textContent = message;
const host = "https://lichess.org";
const client_id = "gm-academy-app";
const redirect_uri = location.origin + "/lichess.html";
const owner = window.academyLocalProfile;
const key = "gm-lichess:" + owner + ":";
const get = name => sessionStorage.getItem(key + name);
const put = (name,value) => value ? sessionStorage.setItem(key + name,value) : sessionStorage.removeItem(key + name);
const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));
const params = new URLSearchParams(location.search);
history.replaceState(null,"",location.pathname);

async function connect() {
  const state = random(), verifier = random();
  const challenge = encode(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)));
  put("oauth",JSON.stringify({state,verifier,at:Date.now()}));
  location.assign(host + "/oauth?" + new URLSearchParams({
    client_id,redirect_uri,state,response_type:"code",scope:"board:play",
    code_challenge:challenge,code_challenge_method:"S256"
  }));
}
async function exchange() {
  const pending = JSON.parse(get("oauth") || "null");
  put("oauth",null);
  if (!pending || params.get("state") !== pending.state || Date.now()-pending.at > 600000) throw Error();
  const res = await fetch(host+"/api/token",{
    method:"POST",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(15000),
    body:new URLSearchParams({client_id,redirect_uri,code:params.get("code"),
      grant_type:"authorization_code",code_verifier:pending.verifier})
  });
  if (!res.ok) throw Error();
  const data = await res.json();
  if (!data.access_token) throw Error();
  put("token",data.access_token);
}

let account, gameId, full, state, side, chess, last, selected, received;
let live = false, locked = true, generation = 0, controller, reconnects = 0;
function reset() {
  generation++;
  controller?.abort();
  controller = new AbortController();
  $("promotion").close();
  selected = null;
  locked = true;
  return generation;
}
async function api(path,options={}) {
  const res = await fetch(host+"/api/"+path,{
    credentials:"omit",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000),
    headers:{Authorization:"Bearer "+get("token")},...options
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) put("token",null);
    if (res.status === 429) put("pause",String(Date.now()+61000));
    throw Error(String(res.status));
  }
  return res;
}
async function stream(path,epoch,onEvent,ready) {
  const signal = controller.signal;
  const response = await api(path,{signal});
  if (epoch !== generation) return;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  ready?.();
  let pending = "";
  while (epoch === generation) {
    let timer;
    const chunk = await Promise.race([reader.read(),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error("timeout")),45000);
    })]).finally(()=>clearTimeout(timer));
    if (chunk.done) throw Error("closed");
    pending += chunk.value;
    const lines = pending.split("\n");
    pending = lines.pop();
    for (const line of lines) if (epoch === generation && line.trim()) onEvent(JSON.parse(line));
  }
}
function lobby(message) {
  reset();
  live = false;
  $("play").hidden = $("cancel").hidden = $("retry").hidden = $("direct").hidden = true;
  $("setup").hidden = false;
  $("connect").hidden = !!account;
  $("seek").hidden = $("pace").hidden = $("disconnect").hidden = !account;
  $("user").textContent = account?.username || "";
  status(message);
}
function failure(epoch) {
  if (epoch !== generation) return;
  const current = reset();
  if (chess) paint();
  $("setup").hidden = $("cancel").hidden = true;
  $("controls").hidden = true;
  $("direct").hidden = false;
  const delay = Number(get("pause"))-Date.now();
  if (gameId && get("token") && delay <= 0 && reconnects < 4) {
    status("Reconnecting to the game…");
    setTimeout(()=>{ if (current === generation) join(gameId); },1000*2**reconnects++);
    return;
  }
  if (gameId) put("game",null);
  $("retry").hidden = false;
  status(delay > 0 ? "Lichess is busy. Wait a minute before reconnecting." :
    "Connection interrupted. Check Lichess for an active game before searching again.");
}
function search() {
  const epoch = reset();
  $("setup").hidden = true;
  $("cancel").hidden = false;
  status("Looking for a Lichess opponent…");
  const [time,increment] = $("pace").value.split("+");
  stream("stream/event",epoch,event=>{
    if (event.type === "gameStart" && event.game.variant?.key === "standard" &&
        event.game.rated === false && ["rapid","classical"].includes(event.game.speed) &&
        ["lobby","api","pool"].includes(event.game.source)) join(event.game.gameId || event.game.id);
  },async ()=>{
    try {
      const response = await api("board/seek",{method:"POST",signal:controller.signal,
        body:new URLSearchParams({time,increment,rated:"false",variant:"standard",color:"random"})});
      await response.text();
      // The seek often closes just before gameStart arrives on the event stream.
      setTimeout(()=>{ if (epoch === generation) location.reload(); },2500);
    } catch { failure(epoch); }
  }).catch(()=>failure(epoch));
}
function join(id) {
  if (!/^[a-zA-Z0-9]{8}$/.test(id)) throw Error("Invalid game");
  const epoch = reset();
  gameId = id;
  put("game",id);
  $("direct").href = host + "/" + id;
  $("direct").hidden = false;
  $("cancel").hidden = $("setup").hidden = $("retry").hidden = true;
  $("controls").hidden = true;
  if (chess) paint();
  status("Loading game…");
  stream("board/game/stream/"+id,epoch,msg=>{
    if (msg.type === "gameFull") {
      if (msg.id !== id || msg.variant.key !== "standard" || msg.rated !== false || !["rapid","classical"].includes(msg.speed) || msg.initialFen !== "startpos") throw Error();
      side = msg.white.id === account.id ? "w" : msg.black.id === account.id ? "b" : null;
      if (!side) throw Error();
      full = msg;
      $("me").textContent = account.username;
      $("them").textContent = msg[side==="w"?"black":"white"].name || "Opponent";
      update(msg.state);
    } else if (msg.type === "gameState" && full) update(msg);
  }).catch(()=>failure(epoch));
}
const terminal = new Set(["mate","resign","stalemate","timeout","draw","outoftime","cheat","noStart","variantEnd","aborted","insufficientMaterialClaim"]);
function update(next) {
  const board = new Chess();
  let move;
  for (const uci of next.moves.split(" ").filter(Boolean)) {
    const from = uci.slice(0,2);
    let to = uci.slice(2,4);
    // The Board API can encode castling as a king move to its own rook.
    if (board.get(from)?.type === "k" && board.get(to)?.type === "r" &&
        board.get(to).color === board.turn()) to = (to[0] === "h" ? "g" : "c")+from[1];
    move = board.move({from,to,promotion:uci[4]});
  }
  if (state && next.moves !== state.moves && move) window.academySound?.move(move);
  if (state && next.moves !== state.moves) reconnects = 0;
  state = next;
  received = performance.now();
  chess = board;
  last = move;
  selected = null;
  $("promotion").close();
  live = next.status === "started" || next.status === "created";
  locked = !live || side !== chess.turn();
  $("play").hidden = false;
  $("controls").hidden = !live;
  $("finished").hidden = live;
  $("draw").disabled = $("resign").disabled = $("decline").disabled = false;
  const offered = side === "w" ? next.bdraw : next.wdraw;
  $("draw").textContent = offered ? "Accept draw" : "Offer draw";
  $("decline").hidden = !offered;
  status(locked ? "Opponent’s move" : "Your move");
  if (!live) {
    if (!terminal.has(next.status)) throw Error();
    reset();
    put("game",null);
    const result = next.winner === "white" ? "1-0" : next.winner === "black" ? "0-1" : next.status === "aborted" || next.status === "noStart" ? "*" : "1/2-1/2";
    chess.header("White",full.white.name || "White","Black",full.black.name || "Black",
      "Site",host+"/"+gameId,"Result",result);
    $("review").hidden = !move || result === "*";
    status((result === "*" ? "Game ended" : result === "1/2-1/2" ? "Draw" : next.winner[0] === side ? "You won" : "You lost")+" · "+next.status);
  }
  paint();
  tick();
}
function tick() {
  if (!state) return;
  for (const color of ["w","b"]) {
    const running = live && chess.turn() === color && state.moves.includes(" ");
    const seconds = Math.max(0,Math.ceil((state[color+"time"]-(running?performance.now()-received:0))/1000));
    $(color === side ? "bottom":"top").textContent = Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
  }
}
setInterval(tick,200);
function paint() {
  const grid = $("grid");
  grid.replaceChildren();
  const squares = chess.board().flat().map((piece,i)=>[piece,i]);
  if (side === "b") squares.reverse();
  for (const [piece,i] of squares) {
    const square = "abcdefgh"[i%8]+(8-Math.floor(i/8));
    const button = document.createElement("button");
    button.dataset.square = square;
    button.classList.toggle("dark",!!((i%8+Math.floor(i/8))%2));
    button.classList.toggle("chosen",selected===square);
    button.setAttribute("aria-label",square+(piece?" "+piece.color+piece.type:""));
    if (piece) button.append(window.academyPiece("kqrbnp".indexOf(piece.type)+(piece.color==="b"?6:0)));
    button.onclick = ()=>pick(square);
    grid.append(button);
  }
  window.ground233(grid,chess,side==="b",last,{locked,selected:selected||undefined,alwaysSelect:true});
}
function pick(to) {
  if (!live || locked || $("promotion").open) return;
  if (chess.get(to)?.color === side) {
    selected = to;
    return;
  }
  const from = selected;
  if (!from) return;
  const move = chess.moves({square:from,verbose:true}).find(m=>m.to===to);
  if (!move) return;
  if (move.promotion) {
    const epoch = generation;
    $("promotion").onclick = event=>{
      if (epoch !== generation || !event.target.value) return;
      $("promotion").close();
      command("move/"+from+to+event.target.value);
    };
    $("promotion").showModal();
  } else command("move/"+from+to);
}
async function command(action) {
  if (!live || controller.signal.aborted || $("controls").hidden || $("draw").disabled) return;
  const epoch = generation, previous = state;
  locked = true;
  paint();
  $("draw").disabled = $("resign").disabled = $("decline").disabled = true;
  status("Waiting for Lichess…");
  try {
    await api("board/game/"+gameId+"/"+action,{method:"POST"});
    setTimeout(()=>{ if(epoch===generation && previous===state) join(gameId); },3000);
  } catch { if (previous===state) failure(epoch); }
}
$("connect").onclick = connect;
$("disconnect").onclick = async ()=>{
  $("setup").hidden = true;
  try {
    await api("token",{method:"DELETE"});
    put("token",null);
    account = null;
    lobby("Disconnected.");
  } catch { failure(generation); }
};
$("seek").onclick = search;
$("cancel").onclick = ()=>{reset();location.reload();};
$("retry").onclick = ()=>location.reload();
$("resign").onclick = ()=>{if(confirm("Resign this Lichess game?")) command("resign");};
$("draw").onclick = ()=>command("draw/yes");
$("decline").onclick = ()=>command("draw/no");
$("again").onclick = ()=>location.reload();
$("review").onclick = ()=>{
  if (live || !terminal.has(state?.status) || $("review").hidden) return;
  sessionStorage.setItem("gm-lichess-review:"+owner,JSON.stringify({pgn:chess.pgn(),side}));
  location.assign("/academy-shell.html#lichess-review");
};
window.addEventListener("pagehide",reset);
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
document.addEventListener("visibilitychange",()=>{
  if (!document.hidden && live && get("token") && !controller.signal.aborted) join(gameId);
});
async function init() {
  if (!owner || owner==="guest") {
    status("Sign in to GM Academy first.");
    $("back").href="/?account=1";
    $("back").textContent="Sign in to GM Academy";
    return;
  }
  if (params.has("code")) {
    try { await exchange(); }
    catch { return lobby("Connection failed or expired. Connect again in this tab."); }
  }
  if (!get("token")) return lobby("Link your Lichess account to play.");
  if (Number(get("pause"))>Date.now()) throw Error();
  account = await (await api("account")).json();
  $("user").textContent = account.username;
  if (get("game")) return join(get("game"));
  const {nowPlaying} = await (await api("account/playing")).json();
  const ongoing = nowPlaying.find(g=>g.variant.key==="standard" && !g.rated && ["rapid","classical"].includes(g.speed));
  if (ongoing) return join(ongoing.gameId);
  lobby("Choose a time control.");
}
init().catch(()=>failure(generation));
