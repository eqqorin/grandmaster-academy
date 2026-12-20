import { Chess } from "./assets/chess.mjs";
import { add, button, controls, paint, sideName } from "./ui68.js?v=78";
import { record } from "./training.js?v=67";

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
  function begin() {
    reset();
    end=performance.now()+30000;
    start.disabled=flip.disabled=true;
    score=misses=0;
    goal=random(all);last="";
    tick();timer=setInterval(tick,100);
  }
  function tick() {
    const seconds=Math.ceil((end-performance.now())/1000);
    stats.textContent=score+" correct · "+misses+" missed";
    if (seconds>0) {
      ui.turn.textContent="Find "+goal+" · "+seconds+"s";
      return;
    }
    clearInterval(timer);end=0;
    ui.turn.textContent="Time’s up · "+score+" correct";
    start.disabled=flip.disabled=false;
    if(score)record("vision");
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
    last=s;
    tiles.get(s).classList.add(s===goal?"hit78":"miss78");
    if (s===goal) {score++;goal=random(all.filter(x=>x!==s));}
    else misses++;
    tick();
  }
  reset();
  cleanup=()=>clearInterval(timer);
}
const coord=s=>[s.charCodeAt(0)-97,Number(s[1])-1];
function canCapture(pos,a,b) {
  if (!pos[a] || !pos[b] || a===b) return false;
  const [x,y]=coord(a),[u,v]=coord(b), dx=u-x,dy=v-y;
  if(pos[a]==="n")return Math.abs(dx*dy)===2;
  if(pos[a]==="r"?dx*dy!==0:Math.abs(dx)!==Math.abs(dy))return false;
  for (let i=1;i<Math.max(Math.abs(dx),Math.abs(dy));i++)
    if (pos["abcdefgh"[x+i*Math.sign(dx)]+(y+i*Math.sign(dy)+1)])return false;
  return true;
}
function take(pos,a,b) {
  const copy={...pos,[b]:pos[a]};
  delete copy[a];
  return copy;
}
// Reverse a legal capture at each step, leaving a guaranteed way back.
export function makeDrill(size) {
  const pos={[random(all)]:random(["r","b","n"])};
  while (Object.keys(pos).length<size) {
    const options=[];
    for(const dst of Object.keys(pos))
      for(const src of all)
        if(!pos[src] && canCapture({...pos,[src]:pos[dst]},src,dst))options.push([src,dst]);
    if(!options.length)break;
    const [a,b]=random(options);
    pos[a]=pos[b];pos[b]=random(["r","b","n"]);
  }
  return pos;
}
export function solution(pos) {
  const keys=Object.keys(pos);
  if (keys.length===1) return [];
  for(const a of keys)for(const b of keys)if(canCapture(pos,a,b)) {
    const rest=solution(take(pos,a,b));
    if(rest)return [[a,b],...rest];
  }
  return null;
}
function captures(root) {
  const ui=layout(root,"Capture Drill");
  add(ui.right,"p","Move one piece onto another using its normal moves. Keep capturing until one piece remains.");
  const bar=controls(ui.right);
  const pick=add(bar,"select","");
  pick.setAttribute("aria-label","Number of pieces");
  for(const n of [3,4,5,6,7])pick.add(new Option(n+" pieces",n));
  let history=[],pos,from="",won=false;
  const message=add(ui.right,"p");
  message.setAttribute("role","status");
  const hint=button(bar,"Hint",()=>{
    const line=solution(pos);
    message.textContent=line?"Try "+line[0].join(" → "):"No solution from here. Undo a capture.";
  });
  const reset=()=>{history=[];pos=makeDrill(Number(pick.value));won=false;draw();};
  const undo=button(bar,"Undo",()=>{if(history.length){pos=history.pop();draw();}});
  button(bar,"New puzzle",reset,true);
  pick.onchange=reset;
  function draw(){
    from="";
    const count=Object.keys(pos).length;
    ui.turn.textContent=count===1?"Solved!":count+" pieces left";
    hint.disabled=count===1;
    undo.disabled=!history.length;
    message.textContent="";
    if(count===1&&!won){record("captures");won=true;}
    const tiles=squares(ui,false,s=>{
      if(from && canCapture(pos,from,s)) {
        history.push(pos);pos=take(pos,from,s);draw();return;
      }
      from=pos[s]&&s!==from?s:"";
      for(const [sq,b] of tiles) {
        b.classList.toggle("selected",sq===from);
        b.classList.toggle("legal",canCapture(pos,from,sq));
      }
    });
    for (const [sq,piece] of Object.entries(pos)) {
      const b=tiles.get(sq);
      b.setAttribute("aria-label",sq+" "+({n:"Knight",r:"Rook",b:"Bishop"})[piece]);
      b.prepend(window.academyPiece("kqrbnp".indexOf(piece)));
    }
  }
  reset();
}

const hill = ["d4","d5","e4","e5"];
function variants(root){
  const ui=layout(root,"Chess variants");
  const bar=controls(ui.right), kind=add(bar,"select",""), opponent=add(bar,"select","");
  kind.setAttribute("aria-label","Variant");opponent.setAttribute("aria-label","Opponent");
  kind.add(new Option("Three-check","three"));kind.add(new Option("King of the Hill","hill"));
  opponent.add(new Option("Practice bot","bot"));opponent.add(new Option("Two players","both"));
  const rules=add(ui.right,"p"), counter=add(ui.right,"p"), actions=controls(ui.right), notation=add(ui.right,"p");
  let g, checks, positions, finished, timer, flipped=false;
  const positionKey=()=>g.fen().split(" ").slice(0,4).join(" ")+(kind.value==="three"?checks.w+"/"+checks.b:"");
  function reset(){
    clearTimeout(timer);g=new Chess();checks={w:0,b:0};positions=[positionKey()];finished=false;
    rules.textContent=(kind.value==="three"?"Give three checks or checkmate.":"Reach a highlighted center square with your king or checkmate.")+" Unrated on this device.";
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
    window.academySound?.play(g.isCheck()?"check":m.captured?"capture":"move");
    draw();
    if (finished) {
      const result=g.isCheckmate()||victory?m.color==="w"?"1-0":"0-1":"1/2-1/2";
      ui.turn.textContent=reason+" · "+result;
      window.academyResult({position:g,board:ui.board,side:opponent.value==="bot"?"w":null,
        result,reason,announce:true,replay:reset,review:null,reviewNotice:""});
    }
  }
  function draw(){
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
    },280);
  }
  button(actions,"New game",reset,true);button(actions,"Flip",()=>{flipped=!flipped;draw();});
  kind.onchange=opponent.onchange=reset;
  reset();
  cleanup=()=>clearTimeout(timer);
}
function year(root){
  const year=new Date().getFullYear();
  let data={};
  try {data=JSON.parse(localStorage.getItem("gm-study"))||{};} catch {}
  const days=Object.entries(data.days||{}).filter(([date])=>date.startsWith(year+"-"));
  const wins=Object.entries(data.wins||{}).filter(([,date])=>String(date).startsWith(year+"-"));
  const lessons=wins.filter(([id])=>/^unit\d+$/.test(id));
  const openings=wins.filter(([id])=>id.startsWith("opening-")||id.startsWith("line-"));
  const panel=add(root,"div","","panel");
  add(panel,"h2",year+" · Your Year in Chess");
  add(panel,"p","First-time mastery recorded in your Academy training profile.");
  const grid=add(panel,"div","","stats");
  for(const [name,value] of [["Active days",days.length],["Exercises",wins.length],["Lessons",lessons.length],["Opening lines",openings.length]]){
    const box=add(grid,"div","","stat");
    add(box,"strong",value);add(box,"span",name);
  }
  const peak=days.sort((a,b)=>b[1]-a[1])[0];
  if(peak)add(panel,"p","Best practice day · "+peak[0]+" · "+peak[1]+" new exercises");
  else add(panel,"p","Solve an exercise without hints to start your record.");
  const bar=controls(panel);
  button(bar,"Lessons",()=>page("paths"),true);button(bar,"Training record",()=>page("progress"));
}
export function show(id) {
  const root=document.getElementById(id);
  root.replaceChildren();
  ({vision,captures,variants,year})[id](root);
}
