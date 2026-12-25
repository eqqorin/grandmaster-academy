import { Chess } from "./assets/chess.mjs";
import { add, button, controls, paint, sideName } from "./ui68.js?v=125";
import { record } from "./training.js?v=123";

const cell = i => "abcdefgh"[i % 8]+(8-(i>>3));
const all = Array.from({length:64},(_,i)=>cell(i));
const random = list => list[Math.floor(Math.random()*list.length)];
let cleanup = () => {};
window.addEventListener("visit",()=>{cleanup();cleanup=()=>{};});
function stylePieces() { window.academyPaintBoard?.(); }
function layout(root,label) {
  const grid = add(root,"div","","layout");
  const left = add(grid,"div","","playArea78"), right=add(grid,"div","","panel");
  const turn=add(left,"strong","","prompt78");
  const board = add(left,"div","","board"), promotion=controls(left);
  if(root.id==="variants") board.addEventListener("click",stylePieces);
  board.setAttribute("aria-label",label);
  promotion.classList.add("promo68");
  add(right,"h2",label);
  return {left,right,turn,board,promotion};
}
function squares(ui,flip,act) {
  ui.board.replaceChildren();
  const map = new Map();
  for (let i=0;i<64;i++) {
    const sq=all[flip?63-i:i];
    const b=add(ui.board,"button","","sq "+(((i>>3)+i)%2?"dark":"light"));
    b.dataset.square=sq;
    b.setAttribute("aria-label",sq);
    b.onclick=()=>act(sq);
    if (i%8===0 || i>=56) add(b,"span",sq,"coord");
    map.set(sq,b);
  }
  return map;
}
function vision(root) {
  const ui=layout(root,"Vision Trainer");
  let black=false, score=0, misses=0, goal="", last="", end=0, timer;
  const key=()=> "gm-vision78:"+window.academyLocalProfile+":"+(black?"b":"w");
  add(ui.right,"p","Find as many squares as you can in 30 seconds. A miss keeps the same target.");
  const stats=add(ui.right,"p"), best=add(ui.right,"p"), bar=controls(ui.right);
  const start=button(bar,"Start",begin,true);
  const flip=button(bar,"Play as Black",()=>{black=!black;reset();});
  const show=button(bar,"Hide coordinates",()=>{
    const hide=ui.board.classList.toggle("blind78");
    show.textContent=hide?"Show coordinates":"Hide coordinates";
  });
  let tiles;
  function reset() {
    tiles=squares(ui,black,hit);
    flip.textContent=black?"Play as White":"Play as Black";
    ui.turn.textContent=(black?"Black":"White")+" at the bottom";
    stats.textContent="";
    let n=0;
    try {n=Number(localStorage.getItem(key()))||0;} catch {}
    best.textContent="Personal best · "+n;
  }
  let session286,dirty286=false;
  function publish286(done=false){
    if(!session286)return;
    dirty286=false;
    const value={...session286,seq:++session286.seq,black,score,misses,goal,done};
    window.dispatchEvent(new CustomEvent('practiceClock286',{detail:{name:'vision286',value}}));
  }
  function begin() {
    session286={id:crypto.randomUUID(),started:Date.now(),seq:0};
    reset();
    end=performance.now()+30000;
    start.disabled=flip.disabled=true;
    score=misses=0;
    goal=random(all);last="";
    publish286();tick();timer=setInterval(tick,100);
  }
  function tick() {
    const seconds=Math.ceil((end-performance.now())/1000);
    stats.textContent=score+" correct · "+misses+" missed";
    if (seconds>0) {
      ui.turn.textContent="Find "+goal+" · "+seconds+"s";
      return;
    }
    clearInterval(timer);end=0;
    if(!session286?.observer)publish286(true);
    ui.turn.textContent="Time’s up · "+score+" correct";
    start.disabled=flip.disabled=false;
    if(session286?.observer)return;
    if(score)record("vision");
    window.dispatchEvent(new CustomEvent("practiceResult279",{detail:{mode:"vision",
      detail:(black?"Black":"White")+" · "+score+" correct · "+misses+" missed"}}));
    try {
      const n=Math.max(Number(localStorage.getItem(key()))||0,score);
      localStorage.setItem(key(),String(n));
      best.textContent="Personal best · "+n;
    } catch {}
  }
  function hit(s) {
    if (!end) return;
    if (performance.now()>=end) return tick();
    tiles.get(last)?.classList.remove("hit78","miss78");
    session286.observer=false;dirty286=true;
    last=s;
    tiles.get(s).classList.add(s===goal?"hit78":"miss78");
    if (s===goal) {score++;goal=random(all.filter(x=>x!==s));}
    else misses++;
    tick();
  }
  reset();
  const refresh=({detail:{changed}})=>{
    if(!end&&changed.includes(black?'visionBlack':'visionWhite')){
      best.textContent="Personal best · "+(Number(localStorage.getItem(key()))||0);
    }
    if(!changed.includes('vision286')||dirty286)return;
    const v=JSON.parse(localStorage.getItem("gm-study"))?.vision286;
    if(!v||typeof v.id!=='string'||!all.includes(v.goal)||![v.started,v.seq,v.score,v.misses].every(Number.isSafeInteger)||
       end&&session286?.id!==v.id||session286?.id===v.id&&v.seq<=session286.seq)return;
    const left=v.started+30000-Date.now();
    if(v.done||left<=0){
      if(session286?.id===v.id){clearInterval(timer);end=0;start.disabled=flip.disabled=false;
        stats.textContent=v.score+" correct · "+v.misses+" missed";ui.turn.textContent="Time’s up"}
      return;
    }
    if(left>30000)return;
    session286={id:v.id,started:v.started,seq:v.seq,observer:true};
    black=!!v.black;reset();goal=v.goal;last="";score=v.score;misses=v.misses;
    end=performance.now()+left;start.disabled=flip.disabled=true;
    clearInterval(timer);tick();timer=setInterval(tick,100);
  };
  window.addEventListener('progressLive286',refresh);
  const send286=setInterval(()=>{if(end&&dirty286)publish286()},1500);
  cleanup=()=>{if(dirty286)publish286();clearInterval(send286);clearInterval(timer);window.removeEventListener('progressLive286',refresh)};
}
const hill = ["d4","d5","e4","e5"];
let pending280;
export function prepareVariant280(row,update=null){
  const data=row.board;
  if(data.kind!=='variants'||!['hill','three'].includes(data.mode)||!['bot','both'].includes(data.opponent)||
    data.start!==new Chess().fen()||!Array.isArray(data.moves)||data.moves.length>5000)return;
  const board=new Chess(),counts={w:0,b:0},seen=[];
  const key=()=>board.fen().split(" ").slice(0,4).join(" ")+(data.mode==="three"?counts.w+"/"+counts.b:"");
  seen.push(key());
  let ended=false;
  for(const lan of data.moves){
    if(ended)return;
    if(typeof lan!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(lan))return;
    const m=board.move(lan);
    if(board.isCheck())counts[m.color]++;
    seen.push(key());
    if(board.isCheckmate()||board.isStalemate()||board.isDrawByFiftyMoves()||
      (data.mode==='three'?counts[m.color]>=3:m.piece==='k'&&hill.includes(m.to))||
      seen.filter(k=>k===seen.at(-1)).length>=3||
      (data.mode==='three'&&!board.board().flat().some(p=>p&&p.type!=="k")))ended=true;
  }
  if(board.fen()!==data.fen||ended!==!!data.finished||(!update&&ended))return;
  if(update)return ()=>update(board,counts,seen,ended);
  return ()=>{
    if(window.inMatch)return;
    pending280={row,board,counts,seen};page('variants');
  };
}
function variants(root){
  const ui=layout(root,"Chess variants");
  const bar=controls(ui.right), kind=add(bar,"select",""), opponent=add(bar,"select","");
  kind.setAttribute("aria-label","Variant");opponent.setAttribute("aria-label","Opponent");
  kind.add(new Option("Three-check","three"));kind.add(new Option("King of the Hill","hill"));
  opponent.add(new Option("Practice bot","bot"));opponent.add(new Option("Two players","both"));
  const rules=add(ui.right,"p"), counter=add(ui.right,"p"), actions=controls(ui.right), notation=add(ui.right,"p");
  let g, checks, positions, finished, timer, flipped=false,writer;
  const notice=add(ui.right,'small','');
  function follow282(){
    const key=writer;
    window.gameSaves280?.follow?.('variants',key,()=>!!key&&key===writer&&!finished&&ui.board.isConnected,row=>{
      if(!row){
        writer=null;notice.textContent='Removed on another device · Next move starts a separate game';return false;
      }
      if(row.board.mode!==kind.value||row.board.opponent!==opponent.value)return false;
      const apply=prepareVariant280(row,(board,counts,seen,end)=>{
        g=board;checks=counts;positions=seen;finished=end;ui.promotion.replaceChildren();
        draw(true);
        if(end){ui.turn.textContent='Game finished';writer=null}
        notice.textContent=end?'Finished on another device':'Synced · Move '+g.moveNumber();
      });
      if(!apply)return false;
      apply();return true;
    });
  }
  function checkpoint(){
    const saves=window.gameSaves280;
    if(!saves||window.inMatch)return;
    const key=writer??=saves.writer();
    saves.save(key,{finished,kind:'variants',mode:kind.value,opponent:opponent.value,flipped,
     start:new Chess().fen(),fen:g.fen(),moves:g.history({verbose:true}).map(m=>m.lan)},
     text=>{if(key===writer)notice.textContent=text});
    follow282();
  }
  const positionKey=()=>g.fen().split(" ").slice(0,4).join(" ")+(kind.value==="three"?checks.w+"/"+checks.b:"");
  function reset(){
    writer=null;follow282();notice.textContent="";clearTimeout(timer);g=new Chess();checks={w:0,b:0};positions=[positionKey()];finished=false;
    rules.textContent=(kind.value==="three"?"Give three checks or checkmate.":"Reach a highlighted center square with your king or checkmate.")+" Unrated practice.";
    draw();
  }
  function play(m){
    if(finished || window.inMatch || root.classList.contains("hidden"))return;
    g.move(m);
    if(g.isCheck())checks[m.color]++;
    const key=positionKey();positions.push(key);
    const victory=kind.value==="three"?checks[m.color]===3:m.piece==="k"&&hill.includes(m.to);
    const reason=g.isCheckmate()?"Checkmate":victory?kind.selectedOptions[0].text:g.isStalemate()?"Stalemate":
      g.isDrawByFiftyMoves()?"Fifty moves":positions.filter(x=>x===key).length===3?"Threefold repetition":
      (kind.value==="three" && !g.board().flat().some(p=>p&&p.type!=="k"))?"Insufficient material":"";
    finished=!!reason;
    checkpoint();
    window.academySound?.play(g.isCheck()?"check":m.captured?"capture":"move");
    draw();
    if (finished) {
      const result=g.isCheckmate()||victory?m.color==="w"?"1-0":"0-1":"1/2-1/2";
      ui.turn.textContent=reason+" · "+result;
      window.dispatchEvent(new CustomEvent("practiceResult279",{detail:{mode:kind.value,
        detail:opponent.selectedOptions[0].text+" · "+result+" · "+reason+" · "+g.history().length+" plies"}}));
      window.academyResult({position:g,board:ui.board,side:opponent.value==="bot"?"w":null,
        result,reason,announce:true,replay:reset,review:null,reviewNotice:""});
    }
  }
  function draw(remote=false){
    clearTimeout(timer);
    const bot=!finished && opponent.value==="bot"&&g.turn()==="b";
    if(!finished)ui.turn.textContent=sideName(g.turn())+" to move"+(g.inCheck()?" · Check":"");
    counter.textContent=kind.value==="three"?"Checks · White "+checks.w+" / 3 · Black "+checks.b+" / 3":"";
    notation.textContent=g.history().join(" ");
    paint(ui,g,flipped,bot||finished?null:play); stylePieces();
    ui.board.id=kind.value==="hill"?"variantGrid78":"threeGrid78";
    if(kind.value==="hill")for(const b of ui.board.children)
      b.classList.toggle("hill78",hill.includes(b.dataset.square));
    if (bot) timer=setTimeout(()=>{
      const choices=g.moves({verbose:true});
      const score=m=>m.san.endsWith("#")?200:
        kind.value==="hill" && m.piece==="k" && hill.includes(m.to)?100:
        (m.san.endsWith("+")?(kind.value==="three"?12:1):0)+
        (({p:1,n:3,b:3,r:5,q:9})[m.captured]||0)+(hill.includes(m.to)?1:0)+Math.random();
      const ranked=choices.map(m=>[score(m),m]).sort((a,b)=>b[0]-a[0]);
      if(ranked.length)play(ranked[0][1]);
    },remote?15000:280);
  }
  button(actions,"New game",reset,true);button(actions,"Flip",()=>{flipped=!flipped;if(writer&&!finished)checkpoint();draw();});
  kind.onchange=opponent.onchange=reset;
  const saved=pending280;pending280=null;
  if(saved){kind.value=saved.row.board.mode;opponent.value=saved.row.board.opponent}
  reset();
  if(saved){
    g=saved.board;checks=saved.counts;positions=saved.seen;flipped=!!saved.row.board.flipped;
    writer=window.gameSaves280.writer(saved.row);notice.textContent='Resumed from saved games';draw();follow282();
  }
  cleanup=()=>{clearTimeout(timer);writer=null;follow282()};
}
export function show(id) {
  const root=(globalThis.academyViews ?? document).getElementById(id);
  root.replaceChildren();
  ({vision,variants})[id](root);
}
