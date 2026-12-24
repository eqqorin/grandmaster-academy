import { Chess } from "./assets/chess.mjs";
import { rpc } from "./gallery.js?v=123";
import { signedIn } from "./account.js?v=220";

function add(parent,tag,text="",cls=""){
  const node=document.createElement(tag);
  node.textContent=text;
  node.className=cls;
  parent?.append(node);
  return node;
}
function button(root,label,onClick,cls=""){
  const b=add(root,"button",label,cls);
  b.type="button";
  b.onclick=onClick;
  return b;
}
const modal=(globalThis.academyViews ?? document).getElementById("duel113")||add(document.body,"dialog");
const board=(globalThis.academyViews ?? document).getElementById("duelBoard113")||add(modal,"div","","board");
modal.id="duel113";
modal.setAttribute("aria-labelledby","duelTitle113");
board.id="duelBoard113";
board.setAttribute("role","group");
board.setAttribute("aria-label","Puzzle duel position");
let current=null;
const pieceTypes="kqrbnp";
const pieces=["king","queen","rook","bishop","knight","pawn"];
const time=n=>(n/1000).toFixed(3)+"s";
const score=r=>r.state==="solved"?time(r.ms):({
  ready:"Not started",playing:"Playing",missed:"Missed",expired:"Time up"
})[r.state]||"—";
function valid(s){
  return current===s && modal.open && signedIn() && !window.inMatch;
}
function note(parent,text){
  const p=add(parent,"p",text);
  p.setAttribute("role","status");
  return p;
}
function clear(s){
  clearInterval(s.timer);
  clearTimeout(s.poll);
  s.body.replaceChildren();
  board.replaceChildren();
  modal.scrollTop=0;
}
function close(){
  if(modal.open)modal.close();
}
for(const event of ["liveStart","identityChanged","pagehide"])window.addEventListener(event,close);
document.addEventListener("visibilitychange",()=>{
  const s=current;
  if(!document.hidden && s?.id && valid(s) && !s.busy)request(s,"open");
});

function rules(s){
  const row=add(s.body,"div","","duelRule113");
  add(row,"strong","30s");
  add(row,"span","Both players get the same puzzle. Your clock starts when you tap Start.");
  note(s.body,"One attempt each. A wrong move ends your turn. The quickest correct solution wins.");
}

function draw(s,state,until){
  const game=new Chess(state.fen),black=game.turn()==="b";
  let last=null;
  for(const u of state.moves)last=game.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
  const bar=add(s.body,"div","","duelBar113");
  add(bar,"strong",black?"Black to move":"White to move");
  const clock=add(bar,"strong","","duelClock113");
  clock.setAttribute("role","timer");
  const meter=add(s.body,"progress");
  meter.max=30000;
  meter.setAttribute("aria-label","Time remaining");
  s.body.append(board);
  const help=note(s.body,"Tap a piece, then its destination.");
  const promotion=add(s.body,"div","","duelPromote113");
  add(s.body,"small","The clock keeps running if you leave.");
  let from="";
  function choose(move){
    if(s.busy||!valid(s))return;
    if(performance.now()>=until)return request(s,"open");
    const uci=move.from+move.to+(move.promotion||"");
    help.textContent="Checking move…";
    request(s,"move",{ply:state.moves.length,uci});
  }
  function tap(square,choices){
    if(s.busy||!valid(s))return;
    const moves=choices.filter(m=>m.to===square);
    promotion.replaceChildren();
    if(moves.length===1)return choose(moves[0]);
    if(moves.length){
      help.textContent="Choose your promotion.";
      for(const m of moves)button(promotion,pieces[pieceTypes.indexOf(m.promotion)],()=>choose(m));
      return;
    }
    from=from!==square && game.get(square)?.color===game.turn()?square:"";
    help.textContent=from?"Choose a highlighted square.":"Tap a piece, then its destination.";
    paint();
  }
  function paint(){
    const focus=board.contains(document.activeElement)?document.activeElement.dataset.square:"";
    const choices=from?game.moves({square:from,verbose:true}):[];
    const cells=document.createDocumentFragment();
    for(let i=0;i<64;i++){
      const j=black?63-i:i,f=j%8,r=8-Math.floor(j/8),sq="abcdefgh"[f]+r;
      const p=game.get(sq),color=p?.color==="w"?"white":"black";
      const glyph=p?(p.color==="w"?"♔♕♖♗♘♙":"♚♛♜♝♞♟")[pieceTypes.indexOf(p.type)]:"";
      const b=button(cells,glyph,()=>tap(sq,choices),"sq "+color+((f+r)%2?" dark":" light"));
      b.dataset.square=sq;
      const legal=choices.some(m=>m.to===sq);
      if(sq===last?.from||sq===last?.to)b.classList.add("last");
      if(sq===from)b.classList.add("selected");
      if(legal)b.classList.add("legal");
      b.setAttribute("aria-label",sq+(p?" "+color+" "+pieces[pieceTypes.indexOf(p.type)]:" empty")+(legal?", legal move":""));
      add(b,"span",sq,"coord");
    }
    board.replaceChildren(cells);
    if(focus)board.querySelector('[data-square="'+focus+'"]')?.focus({preventScroll:true});
  }
  function tick(){
    if(!valid(s))return clearInterval(s.timer);
    const left=Math.max(0,until-performance.now());
    clock.textContent=(left/1000).toFixed(1)+"s";
    clock.classList.toggle("urgent113",left<=5000);
    meter.value=left;
    if(left===0&&!s.busy){
      clearInterval(s.timer);
      help.textContent="Checking result…";
      request(s,"open");
    }
  }
  paint();
  s.timer=setInterval(tick,100);
  tick();
}

function summary(s,data){
  const scores=add(s.body,"div","","duelScores113");
  for(const [who,player] of [["You",data.me],[s.handle,data.friend]]){
    const cell=add(scores,"div");
    add(cell,"small",who);
    add(cell,"strong",score(player));
  }
  if(data.me.state==="ready"){
    rules(s);
    button(s.body,"Start · 30 seconds",()=>request(s,"start"),"duelPrimary113");
    return;
  }
  if(data.winner==="pending"){
    note(s.body,data.friend.state==="playing"?s.handle+" is solving the puzzle.":"Waiting for "+s.handle+". You can reopen this challenge later.");
    button(s.body,"Refresh result",()=>request(s,"open"));
    s.poll=setTimeout(()=>{
      if(!document.hidden&&valid(s))request(s,"open");
    },data.friend.state==="playing"?4000:12000);
  }else{
    add(s.body,"strong",{
      me:"You won!",friend:s.handle+" won",draw:"It’s a tie!",none:"Neither player solved it"
    }[data.winner],"duelResult113");
    button(s.body,"Back to Friends",close,"duelPrimary113");
  }
}
async function request(s,op,args={}){
  if(!valid(s)||s.busy)return;
  s.busy=true;
  clearTimeout(s.poll);
  modal.setAttribute("aria-busy","true");
  const started=performance.now();
  try{
    const data=await rpc("academy_duel113",{op,payload:s.id?{id:s.id,...args}:args});
    if(!valid(s))return;
    clear(s);
    if(data?.error){
      note(s.body,({
        slow:"Too many requests. Please wait before trying again.",
        empty:"No practice puzzles are available right now.",
        unavailable:"This duel isn’t available. You need to be mutual friends.",
        invalid:"This challenge could not be loaded."
      })[data.error]||"Challenge unavailable.");
      button(s.body,"Back to Friends",close);
      return;
    }
    if(op==="create"){
      if(!data?.id)throw Error();
      s.sent=true;
      close();
      return;
    }
    if(!data.me||!data.friend||data.id!==s.id)throw Error();
    if(op==="move"&&data.me.state==="solved")window.dispatchEvent(new Event("puzzleSolved125"));
    if(data.me.state==="playing"){
      const now=performance.now();
      draw(s,data.me,now+data.me.remaining-(now-started)/2);
    }else summary(s,data);
  }catch{
    if(!valid(s))return;
    clear(s);
    note(s.body,op==="create"?"Couldn’t confirm delivery. Retry to check this invitation.":"Couldn’t connect. A started clock keeps running.");
    button(s.body,"Retry",()=>request(s,op,args),"duelPrimary113");
  }finally{
    s.busy=false;
    if(current===s)modal.removeAttribute("aria-busy");
  }
}

function open(handle,id=null){
  if(current||window.inMatch||!signedIn())return Promise.resolve(false);
  modal.replaceChildren();
  const bar=add(modal,"div","","duelBar113");
  add(bar,"h2","Puzzle duel").id="duelTitle113";
  button(bar,"×",close,"duelClose113").setAttribute("aria-label","Close puzzle duel");
  const s={handle,id,body:add(modal,"div","","duelBody113"),sent:false,busy:false};
  current=s;
  return new Promise(resolve=>{
    modal.onclose=()=>{
      clear(s);
      modal.replaceChildren(board);
      modal.onclose=null;
      current=null;
      resolve(s.sent);
    };
    modal.showModal();
    if(id){
      note(s.body,"Loading your duel…");
      request(s,"open");
    }else{
      const nonce=crypto.randomUUID();
      add(s.body,"strong","Challenge "+handle,"duelResult113");
      rules(s);
      button(s.body,"Send puzzle duel",()=>request(s,"create",{handle,nonce}),"duelPrimary113");
      add(s.body,"small","Both players can open the challenge under Friends when ready.");
    }
  });
}
export function openDuel265(handle,id){return open(handle,id);}
export function createDuel113(handle){return open(handle);}
export function duelCard113(item,handle){
  const b=button(null,"",()=>open(handle,item.id),"duelCard113");
  add(b,"strong","Puzzle duel");
  add(b,"small","30s each · Open challenge");
  return b;
}
