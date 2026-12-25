import { puzzles } from "./library-data.js?v=76";
import { positionKey } from "./puzzle-flow97.js?v=156";
import { rpc, flag } from "./gallery.js?v=123";
import { access } from "./account.js?v=220";
import { Chess } from "./assets/chess.mjs";
import {choosePractice187,rememberPractice187} from "./rush-practice187.js";
import {ghostScore,readGhost} from "./metrics200.js";
let ghost,trace,ghostKey,began;
function startTrace(){
  ghostKey="gm84:"+window.academyLocalProfile+":rush200:"+bestKey();
  try{ghost=readGhost(localStorage.getItem(ghostKey))}catch{ghost=[]}
  trace=[];
  began=performance.now();
}
function saveTrace(){
  if(!trace||!ghostKey||!trace.length)return;
  try{
    const prior=readGhost(localStorage.getItem(ghostKey));
    if(trace.length>prior.length||(trace.length===prior.length&&trace.at(-1)<prior.at(-1)))
      localStorage.setItem(ghostKey,JSON.stringify(trace));
  }catch{}
  trace=null;
}
const el = (id) => (globalThis.academyViews ?? document).getElementById(id);
let pool = [],
  game,
  row,
  step = 0,
  from = null,
  score = 0,
  misses = 0,
  used = new Set(),
  active = false,
  deadline = 0,
  timer,
  mode = "survival";
const root = el("rushBoard"),
  status = el("rushStatus");
function bestKey() {
  return phase.value === "mixed" ? mode : mode + ":" + phase.value;
}
function best() {
  try {
    return (
      Number(
        JSON.parse(localStorage.getItem("gm-rush-v1") || "{}")[bestKey()],
      ) || 0
    );
  } catch {
    return 0;
  }
}
let recentPractice=[];
const recentKey="gm-rush-practice-recent-v187";
function getRecent(){
  try{
    const rows=JSON.parse(localStorage.getItem(recentKey)||"[]");
    if(Array.isArray(rows))return rows.filter(x=>typeof x==="string"&&x.length<=180).slice(-100);
  }catch{}
  return [];
}
let promotion = null;
function closePromotion() {
  promotion?.remove();
  promotion = null;
}
function shareScore117(kind){
  el("rushShare117")?.remove();
  const share=document.createElement("button");
  share.type="button";share.id="rushShare117";share.textContent="Share score";
  const heading=score+" solved";
  const label="Academy Tactics Trial · "+kind+" · "+(mode==="survival"?"Survival":mode+"-minute")+" · "+misses+" mistakes";
  share.onclick=async()=>{
    const {shareCard}=await import("./training.js?v=123");
    shareCard(heading,label,new URL("./?go=rush",location.href).href,status);
  };
  status.after(share);
}
function finish(reason) {
  if(!ranked){
    push286(true);
    saveTrace();
    window.dispatchEvent(new CustomEvent("practiceResult279",{detail:{mode:String(mode),
      detail:phase.value+" · "+score+" solved · "+misses+" mistakes"}}));
  }
  reset();
  el("rushStats").textContent = score + " solved · " + misses + "/3 mistakes";
  let high = best();
  try {
    const data = JSON.parse(localStorage.getItem("gm-rush-v1") || "{}");
    data[bestKey()] = Math.max(high, score);
    localStorage.setItem("gm-rush-v1", JSON.stringify(data));
  } catch {}
  status.textContent =
    reason + " · " + score + " solved · Personal best " + Math.max(high, score);
  el("rushStart").textContent = "Restart run";
  if(score>high)window.dispatchEvent(new CustomEvent("rushRecord124",{detail:score}));
  shareScore117("Practice");
}
function tick() {
  if (!active) return;
  const left = deadline ? Math.max(0, deadline - Date.now()) : 0;
  const seconds = Math.ceil(left / 1000);
  const pace=!ranked&&ghost?.length?ghostScore(ghost,performance.now()-began):null;
  const display =
    score +
    " solved · " +
    misses +
    "/3 mistakes" +
    (deadline && mode !== "survival"
      ? " · " + Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0")
      : "") + (pace===null?"":" · Best pace "+pace+" ("+(score>pace?"+":"")+(score-pace)+")");
  if (el("rushStats").textContent !== display) el("rushStats").textContent = display;
  if (deadline && !left) {
    if (ranked) {
      if (!busy) server("resume");
    } else if(session286?.observer){reset();status.textContent="Time expired"}
    else finish("Time expired");
  }
}
function next() {
  closePromotion();
  if (!active) return;
  row=choosePractice187(pool,{phase:phase.value,score,used,recent:recentPractice});
  if(!row)return finish("All puzzles completed");
  used.add(row[6]);
  recentPractice=rememberPractice187(recentPractice,row[6]);
  try{localStorage.setItem(recentKey,JSON.stringify(recentPractice));}catch{}
  game = new Chess(row[1]);
  step = 0;
  from = null;
  status.textContent =
    "Difficulty " +
    row[3] +
    " · " +
    (game.turn() === "w" ? "White" : "Black") +
    " to move";
  push286();
  draw();
  tick();
}
function draw() {
  const black = row[1].split(" ")[1] === "b";
  const last=game.history({verbose:true}).at(-1);
  const orientation=black?"b":"w";
  if(root.children.length!==64||root.dataset.rushOrientation187!==orientation){
    const fragment=document.createDocumentFragment();
    for(let i=0;i<64;i++){
      const j=black?63-i:i,b=document.createElement("button");
      b.type="button";
      b.dataset.square="abcdefgh"[j%8]+(8-(j>>3));
      b.onclick=()=>select(b.dataset.square);
      fragment.append(b);
    }
    root.dataset.rushOrientation187=orientation;
    root.replaceChildren(fragment);
  }
  // Keep stable tile identity and focus, repaint only pieces that changed.
  // The appearance renderer replaces glyphs with the player's selected artwork.
  for(let i=0;i<64;i++){
    const j=black?63-i:i,b=root.children[i],s=b.dataset.square,p=game.get(s);
    const signature=p?p.color+p.type:"";
    const cls="sq "+(((j%8)+(j>>3))%2?"dark":"light")+(p?.color==="w"?" white":" black")+
      (s===last?.from||s===last?.to?" last":"");
    if(b.className!==cls)b.className=cls;
    if(b.dataset.rushPiece187===signature)continue;
    b.dataset.rushPiece187=signature;
    b.textContent=p?(p.color==="w"?"♔♕♖♗♘♙":"♚♛♜♝♞♟")["kqrbnp".indexOf(p.type)]:"";
    b.setAttribute("aria-label",s+(p?" "+p.color+" "+p.type:""));
    if(i%8===0||i>=56){
      const label=document.createElement("span");
      label.className="coord";label.textContent=s;
      label.dataset.letter=s[0];label.dataset.number=s[1];
      b.append(label);
    }
  }
  // The first position unhides its resize box only once all cells exist.
  window.ground233?.(root,game,black,last,{
    locked:game.turn()!==(black?"b":"w"),onSquare:select
  });
}
function select(s) {
  if (!active || busy || promotion) return;
  tick();
  if (!active || busy) return;
  if (game.get(s)?.color === game.turn()) {
    if (from === s) return;
    from = s;
    // Generate legal moves once per selection, not once per square.
    const targets = new Set(game.moves({square: from, verbose: true}).map(m => m.to));
    for (const tile of root.children) {
      tile.classList.toggle("selected", tile.dataset.square === from);
      tile.classList.toggle("legal", targets.has(tile.dataset.square));
    }
    return;
  }
  if (!from) return;
  const legal = game
    .moves({ square: from, verbose: true })
    .filter((m) => m.to === s);
  if (!legal.length) return;
  if (legal.length > 1) {
    showPromotion(legal);
    return;
  }
  commitMove(legal[0]);
}
function showPromotion(legal) {
  const panel = document.createElement("div");
  promotion = panel;
  panel.setAttribute("role", "group");
  panel.setAttribute("aria-label", "Choose promotion piece");
  panel.style.cssText =
    "display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:12px;margin:8px 0;background:var(--panel,#211b29);border:1px solid #92764b;border-radius:12px";
  const title = document.createElement("strong");
  title.textContent = "Promote to";
  panel.append(title);
  for (const [p, name, glyph] of [
    ["q", "Queen", "♕"],
    ["r", "Rook", "♖"],
    ["b", "Bishop", "♗"],
    ["n", "Knight", "♘"],
  ]) {
    const move = legal.find((m) => m.promotion === p);
    if (!move) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.style.cssText =
      "font-size:36px;min-width:52px;min-height:52px;padding:4px";
    b.textContent =
      game.turn() === "w" ? glyph : { q: "♛", r: "♜", b: "♝", n: "♞" }[p];
    b.setAttribute("aria-label", name);
    b.onclick = () => {
      closePromotion();
      commitMove(move);
    };
    panel.append(b);
  }
  const cancel = document.createElement("button");
  cancel.textContent = "Cancel";
  cancel.onclick = closePromotion;
  panel.append(cancel);
  root.before(panel);
}
function commitMove(m) {
  if (!active) return;
  tick();
  if (!active || busy) return;
  if (ranked) {window.academySound?.move(m);return server("move", m.lan);}
  if(session286)session286.observer=false;
  // The board may offer another immediate mate besides the published line.
  // SAN comes from the legal moves generated for this exact position.
  const mate = m.san.endsWith("#");
  if (m.lan !== row[2][step] && !mate) {
    misses++;
    window.academySound?.play("incorrect");
    if (misses >= 3) return finish("Three mistakes");
    return next();
  }
  game.move(m.lan);
  window.academySound?.move(m);
  step = mate ? row[2].length : step + 1;
  if (step < row[2].length) {
    const reply=game.move(row[2][step++]);
    window.academySound?.move(reply,165);
  }
  if (step === row[2].length) {
    score++;
    if(!ranked&&trace)trace.push(Math.round(performance.now()-began));
    window.dispatchEvent(new Event("rushSolved125"));
    window.academySound?.delayed?.("win",160);
    return next();
  }
  from = null;
  push286();
  draw();
}
const start = el("rushStart"),
  setup = el("rushSetup88"),
  kind = setup.elements.namedItem("kind"),
  phase = setup.elements.namedItem("phase"),
  choice = setup.elements.namedItem("mode"),
  resume = el("rushResume"),
  span = el("rushSpan"),
  list = el("rushLeaders");
let ranked = false,
  busy = false,
  run = null,
  epoch = 0,
  request = 0,
  visible = false;
function controls() {
  start.disabled = busy;
  for(const field of setup.querySelectorAll("fieldset"))field.disabled=active||busy;
  el("rush").classList.toggle("running88",active);
  if(active)el("rushShare117")?.remove();
  start.textContent = active ? "End run" : "Start run";
  resume.hidden = active || busy || kind.value !== "ranked" || window.academyLocalProfile==="guest";
}
function reset() {
  el("rushShare117")?.remove();
  epoch++;
  closePromotion();
  clearInterval(timer);
  window.ground233?.(root,null);
  root.replaceChildren();
  active = busy = ranked = false;
  run = from = null;
  controls();
}
async function leaders() {
  const ticket = ++request;
  if(!visible || active || !el("rushRanks88").open)return;
  list.textContent = "Loading standings…";
  try {
    const rows = await rpc(
      "rush_board",
      { kind: choice.value + ":" + phase.value, span: span.value },
      await access(),
    );
    if (ticket !== request) return;
    list.replaceChildren();
    if (!rows.length)
      list.textContent = "No ranked scores for this period yet.";
    for (const r of rows) {
      const b = document.createElement("button"),
        points = document.createElement("strong");
      const player = document.createElement("span");
      player.append(flag(r.code), r.handle + (r.mine ? " · You" : ""));
      b.append("#" + r.place, player);
      points.textContent = r.score + " solved";
      if (r.mine)
        points.textContent +=
          " · " + r.runs + (r.runs === 1 ? " run" : " runs");
      b.append(points);
      if (r.mine) b.className = "mine";
      b.onclick = () => window.openAcademyPlayer(r.handle);
      list.append(b);
    }
  } catch {
    if (ticket === request)
      list.textContent = "Standings unavailable. Refresh to retry.";
  }
}
let read286=false,session286;
async function loadPool286(){
    if (!pool.length) {
      pool = (await puzzles()).map((p) => {
        const [board, , , , , move] = p[1].split(" ");
        return [
          ...p,
          board.replace(/[^qrbnQRBN]/g, "").length <= 4
            ? "end"
            : Number(move) <= 15
              ? "opening"
              : "middle",
          positionKey(p[1]),
        ];
      });
    }
}
function push286(done=false){
  if(ranked||!session286||!row)return;
  const value={id:session286.id,started:session286.started,seq:++session286.seq,
    mode,phase:phase.value,score,misses,fen:row[1],step,done,used:[...used].slice(-100),trace:trace?.slice(-500)};
  window.dispatchEvent(new CustomEvent('practiceClock286',{detail:{name:'rush286',value}}));
}
async function followPractice286(){
  if(!visible||busy||ranked||kind.value!=='practice'||window.inMatch||document.hidden)return;
  const v=JSON.parse(localStorage.getItem('gm-study'))?.rush286;
  if(!v||typeof v.id!=='string'||!['3','5','survival'].includes(v.mode)||
     !['mixed','opening','middle','end'].includes(v.phase)||
     ![v.seq,v.started,v.score,v.misses,v.step].every(n=>Number.isSafeInteger(n)&&n>=0)||
     active&&v.id!==session286?.id||session286?.id===v.id&&v.seq<=session286.seq)return;
  if(v.done){
    if(active&&v.id===session286?.id){
      reset();status.textContent='Run complete · '+v.score+' solved · '+v.misses+' mistakes';
      el('rushStats').textContent='';
    }
    return;
  }
  const duration=v.mode==='survival'?86400000:Number(v.mode)*60000;
  if(Date.now()<v.started||Date.now()>=v.started+duration)return;
  const ticket=epoch;
  await loadPool286();
  if(ticket!==epoch||!visible||busy||ranked||kind.value!=='practice'||window.inMatch||document.hidden||
    active&&v.id!==session286?.id||session286?.id===v.id&&v.seq<=session286.seq)return;
  const match=pool.find(x=>x[1]===v.fen);
  if(!match||v.step%2||v.step>=match[2].length||!Array.isArray(v.used))return;
  const board=new Chess(match[1]);
  for(const m of match[2].slice(0,v.step))board.move(m);
  session286={id:v.id,seq:v.seq,started:v.started,observer:true};
  mode=choice.value=v.mode;phase.value=v.phase;score=v.score;misses=v.misses;
  used=new Set(v.used);startTrace();began-=Date.now()-v.started;
  if(Array.isArray(v.trace)&&v.trace.every(Number.isSafeInteger))trace=v.trace;
  active=true;deadline=mode==='survival'?0:v.started+duration;
  closePromotion();row=match;step=v.step;game=board;from=null;
  status.textContent='Synced · '+(game.turn()==='w'?'White':'Black')+' to move';
  clearInterval(timer);timer=setInterval(tick,150);controls();draw();tick();
}
window.addEventListener('progressLive286',({detail})=>{
 if(detail.changed.includes('rush286'))followPractice286().catch(()=>{});
});
async function followRanked286(){
 if(read286||!visible||busy||kind.value!=='ranked'||!ranked||!run||window.inMatch||document.hidden||!navigator.onLine)return;
 const before=run,ticket=epoch;
 read286=true;
 try{
   const token=await access();
   if(!token||ticket!==epoch||busy||before!==run||window.inMatch)return;
   const sent=performance.now();
   const data=await rpc('rush_play',{action:'resume',kind:choice.value+':'+phase.value,run_id:before.id,seq:before.seq,uci:null},token);
   if(ticket!==epoch||busy||before!==run||!visible||window.inMatch||document.hidden||data.error||data.id!==before.id||
      (data.status!=='done'&&data.seq<=before.seq))return;
   applyRanked286(data,'follow',sent);controls();
 }catch{/* The server owns the clock and score. Retry on the next read. */}
 finally{read286=false}
}
setInterval(followRanked286,3000);
document.addEventListener('visibilitychange',followRanked286);
window.addEventListener('online',followRanked286);
async function server(action, uci = null) {
  if (busy) return;
  const ticket = epoch;
  busy = true;
  controls();
  try {
    const token = await access();
    if (ticket !== epoch) return;
    if (!token) throw Error("Sign in with a verified account to play ranked.");
    const sent = performance.now();
    const data = await rpc(
      "rush_play",
      {
        action,
        kind: choice.value + ":" + phase.value,
        run_id: run?.id ?? null,
        seq: run?.seq ?? null,
        uci,
      },
      token,
    );
    if (ticket !== epoch) return;
    if (data.error) throw Error(data.error);
    applyRanked286(data,action,sent);
  } catch (e) {
    if (ticket !== epoch) return;
    reset();
    status.textContent =
      e.message === "Service unavailable" || e.name !== "Error"
        ? "Connection interrupted. Resume ranked to synchronize."
        : e.message;
  } finally {
    if (ticket === epoch) {
      busy = false;
      controls();
    }
  }
}
function applyRanked286(data,action,sent){
    if (data.status === "idle") {
      reset();
      status.textContent = "No active ranked run.";
      leaders();
      return;
    }
    if (choice.value !== data.mode || phase.value !== data.phase) {
      phase.value = data.phase || "mixed";
      choice.value = data.mode;
      leaders();
    }
    mode = data.mode;
    score = data.score;
    misses = data.strikes;
    if(action==="move"&&data.result==="solved"){
      window.dispatchEvent(new Event("rushSolved125"));
      if([5,15,25,50,75,100].includes(score))window.dispatchEvent(new Event("trialMilestone204"));
    }
    const sound = { solved: "win", miss: "incorrect" }[
      data.result
    ];
    if (sound) window.academySound?.play(sound);
    if (data.status === "done") {
      reset();
      el("rushStats").textContent =
        score + " solved · " + misses + "/3 mistakes";
      status.textContent =
        misses === 3
          ? "Three mistakes · Ranked run complete"
          : action === "resume"
            ? "Time expired · Ranked run complete"
            : "Ranked run complete";
      shareScore117("Ranked");
      leaders();
      return;
    }
    closePromotion();
    from = null;
    game = new Chess(data.fen);
    if (action === "start" || action === "resume") window.dispatchEvent(new Event("rushStarted125"));
    for (const move of data.history || []) game.move(move);
    if(action==="move"&&data.result==="reply")window.academySound?.move(game.history({verbose:true}).at(-1),100);
    row = [null, data.fen];
    run = data;
    active = ranked = true;
    deadline =
      Date.now() +
      Math.max(100, data.remaining - (performance.now() - sent) / 2);
    status.textContent =
      (data.result === "miss" ? "Miss · " : "") +
      "Difficulty " +
      data.rating +
      " · " +
      (game.turn() === "w" ? "White" : "Black") +
      " to move";
    draw();
    clearInterval(timer);
    timer = setInterval(tick, 150);
    tick();

}
start.onclick = async () => {
  if (busy) return;
  if (active) return ranked ? server("finish") : finish("Run ended");
  if (kind.value === "ranked" && window.academyLocalProfile==="guest")return window.openAccess90(false,"rush");
  if (kind.value === "ranked") return server("start");
  const ticket = epoch;
  busy = true;
  controls();
  try {
    await loadPool286();
    if (ticket !== epoch) return;
    mode = choice.value;
    score = misses = 0;
    used = new Set();
    recentPractice=getRecent();
    startTrace();
    session286={id:crypto.randomUUID(),seq:0,started:Date.now()};
    active = true;
    window.dispatchEvent(new Event("rushStarted125"));
    deadline = mode === "survival" ? 0 : Date.now() + Number(mode) * 60000;
    timer = setInterval(tick, 150);
    next();
  } catch {
    if (ticket === epoch) {
      reset();
      status.textContent = "Unable to load puzzles. Try again.";
    }
  } finally {
    if (ticket === epoch) {
      busy = false;
      controls();
    }
  }
};
resume.onclick = () => server("resume");
function describe(){
  mode=choice.value;
  const high=best();
  el("rushStats").textContent="";
  status.textContent=kind.value==="ranked"
    ? "Earn titles at 5, 15, 25, 50, 75 and 100 solves in one ranked run."
    : (high?"Personal best · "+high+" solved":"Practice scores sync when signed in.")+" Practice does not unlock titles.";
}
setup.onchange=event=>{
  controls();
  describe();
  if(event.target.name!=="kind")leaders();
};
el("rushRanks88").ontoggle=leaders;
controls();
describe();
span.onchange = el("rushRefresh").onclick = leaders;
function visitRush({detail}){
  visible = detail === "rush";
  if (visible) {
    leaders();
    if (!busy && !active && kind.value === "ranked") server("resume");
    if(!busy&&!active&&kind.value==="practice")followPractice286().catch(()=>{});
  } else if(active&&!ranked&&session286?.observer)reset();
  else if (active && !ranked) finish("Run ended");
  else if (active || busy) {
    reset();
    el("rushStats").textContent = "";
    status.textContent = "Resume ranked to continue.";
  }
}
window.addEventListener("progressLive286",({detail:{changed}})=>{
 if(changed.includes("rush246")&&!busy&&!active&&kind.value!=="ranked")describe();
});
window.addEventListener("visit",visitRush);
if(!el("rush").classList.contains("hidden"))visitRush({detail:"rush"});
window.addEventListener("identityChanged", () => {
  if (ranked || busy || active) reset();
  if (visible) leaders();
});
window.addEventListener("online", () => {
  if (visible && kind.value === "ranked" && !busy) server("resume");
});
document.addEventListener("visibilitychange", () => {
  if (visible && !document.hidden && ranked && !busy) server("resume");
});
