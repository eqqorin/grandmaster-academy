import {Chess} from "./assets/chess.mjs";

// Keep dashboard.js as the only owner of queue state, clock presets and invitations.
function setupClocks269() {
  const get = id => document.getElementById(id);
  const mode = get("mode232"), times = get("times232");
  if (!mode || !times || mode.closest(".mode269")) return;
  const head = mode.closest(".matchHead232"), summary = get("customTime235").closest(".summary232");
  const rack = document.createElement("div"), toggle = document.createElement("div");
  const other = document.createElement("button");
  rack.className = "clockRack269";
  toggle.className = "mode269";
  other.type = "button";
  mode.before(toggle);
  toggle.append(mode, other);
  function sync() {
    const rated = mode.value === "rated";
    toggle.classList.toggle("rated269", rated);
    other.textContent = rated ? "Casual" : "Rated";
    other.setAttribute("aria-label", "Switch to " + other.textContent);
  }
  mode.addEventListener("change", sync);
  other.addEventListener("click", () => {
    mode.value = mode.value === "rated" ? "casual" : "rated";
    mode.dispatchEvent(new Event("change", {bubbles:true}));
    mode.focus({preventScroll:true});
  });
  sync();
  head.append(summary);
  times.before(rack);
  rack.append(times, get("expand232"));
  get("customTime235").title = "Custom clock";
  get("expand232").title = "Show or hide all time controls";
}

/* The home board is a local scratch board. Matchmaking, profile data and game
   history stay under the normal account and dashboard modules. */
const home = window.academyViews.getElementById("dashboard62");
function enablePractice269(root) {
  const game = new Chess(), tools = home.querySelector("#scratch269");
  let chosen, grabbed, focus = "e2", last;
  const tiles = () => Array.from(root.querySelectorAll("[data-square]"));
  const tile = name => root.querySelector('[data-square="'+name+'"]');
  const names = {k:"king",q:"queen",r:"rook",b:"bishop",n:"knight",p:"pawn"};
  function render(redraw=false) {
    const targets = chosen ? game.moves({square:chosen,verbose:true}) : [];
    for (const square of tiles()) {
      const id = square.dataset.square, p = game.get(id);
      if (redraw) {
        square.replaceChildren();
        if (p) square.append(window.academyPiece("kqrbnp".indexOf(p.type)+(p.color==="b"?6:0)));
      }
      square.setAttribute("role","button");
      square.setAttribute("aria-label",id+(p?(p.color==="w"?" white ":" black ")+names[p.type]:" empty"));
      square.setAttribute("aria-pressed",String(chosen===id));
      square.tabIndex=id===focus?0:-1;
      square.classList.toggle("selected269",id===chosen);
      square.classList.toggle("last269",last?.from===id || last?.to===id);
      square.classList.toggle("move269",targets.some(m=>m.to===id));
    }
    root.dataset.fen=game.fen();
    tools.hidden=!last;
    tools.querySelector("output").textContent=last?last.san+" · "+(game.isCheckmate()?"Checkmate":game.isDraw()?"Draw":game.turn()==="w"?"White to move":"Black to move"):"";
  }
  function choose(id) {
    if(!id || game.isGameOver()) return;
    focus=id;
    if(chosen && game.moves({square:chosen,verbose:true}).some(m=>m.to===id)){
      last=game.move({from:chosen,to:id,promotion:"q"});
      chosen=null;
      render(true);
      return;
    }
    chosen=chosen!==id && game.get(id)?.color===game.turn()?id:null;
    render();
  }
  function release(){
    if(!grabbed)return;
    grabbed.ghost?.remove();
    grabbed.cell.classList.remove("drag269");
    grabbed=null;
  }
  function clear(){
    release();last=chosen=null;game.reset();focus="e2";render(true);
  }
  root.setAttribute("role","group");
  root.setAttribute("aria-label","Practice board. Play either side by tapping or dragging. Use arrow keys and Enter with a keyboard. Pawns promote to queens.");
  root.onpointerdown=e=>{
    const cell=e.target.closest("[data-square]");
    if(!cell||grabbed||e.button!==0)return;
    e.preventDefault();root.setPointerCapture(e.pointerId);
    grabbed={cell,id:e.pointerId,square:cell.dataset.square,x:e.clientX,y:e.clientY};
  };
  root.onpointermove=e=>{
    const g=grabbed;
    if(!g||g.id!==e.pointerId)return;
    if(!g.ghost){
      if(Math.hypot(g.x-e.clientX,g.y-e.clientY)<6||game.get(g.square)?.color!==game.turn())return;
      const svg=g.cell.querySelector("svg");if(!svg)return;
      chosen=g.square;render();
      g.ghost=svg.cloneNode(true);
      g.ghost.setAttribute("class","piece269");
      g.ghost.style.width=g.ghost.style.height=g.cell.offsetWidth+"px";
      document.body.append(g.ghost);g.cell.classList.add("drag269");
    }
    g.ghost.style.left=e.clientX+"px";g.ghost.style.top=e.clientY+"px";
  };
  root.onpointerup=e=>{
    if(!grabbed||grabbed.id!==e.pointerId)return;
    const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-square]");
    const select=root.contains(cell) && (grabbed.ghost ? cell!==grabbed.cell : cell===grabbed.cell);
    release();
    if(select)choose(cell.dataset.square);
  };
  root.onlostpointercapture=root.onpointercancel=release;
  root.onclick=e=>{if(e.detail===0)choose(e.target.closest("[data-square]")?.dataset.square)};
  root.onkeydown=e=>{
    const cell=e.target.closest("[data-square]");if(!cell)return;
    if(e.key==="Enter"||e.key===" "){e.preventDefault();choose(cell.dataset.square);return}
    if(e.key==="Escape"){chosen=null;render();return}
    const by={ArrowUp:-8,ArrowDown:8,ArrowLeft:-1,ArrowRight:1}[e.key];
    if(!by)return;
    e.preventDefault();
    const list=tiles(),i=list.indexOf(cell);
    if(!list[i+by] || (by===1&&i%8===7) || (by===-1&&i%8===0))return;
    focus=list[i+by].dataset.square;render();tile(focus).focus({preventScroll:true});
  };
  home.querySelector("#reset269").onclick=clear;
  home.querySelector("#undo269").onclick=()=>{
    game.undo();last=game.history({verbose:true}).at(-1);chosen=null;render(true);
    if(!last)tile(focus)?.focus({preventScroll:true});
  };
  new MutationObserver(()=>render()).observe(root,{childList:true});
  window.addEventListener("identityChanged",clear);
  window.addEventListener("visit",release);
  render();
}
function styleHome269(){
  const gate=home.querySelector("#gate124"),head=home.querySelector(".top78");
  if(!gate||!head||head.id==="welcome269")return;
  head.id="welcome269";
  gate.before(head);
  home.querySelector(".deck78").after(gate);
  const stats=document.createElement("div");
  stats.className="stats269";
  stats.append(home.querySelector("#streak78"),home.querySelector("#elo94"));
  const activity=document.createElement("span");
  activity.className="count269";
  const presence=home.querySelector("#presence124");
  function online(){
    const count=presence.textContent.match(/^[\d,]+(?= online)/);
    activity.hidden=!count;
    activity.replaceChildren();
    if(count){
      const label=document.createElement("span");
      label.className="people270";
      label.textContent=count[0]==="1"?" player":" players";
      const total=document.createElement("span");
      total.append(count[0],label," online");
      activity.append(total);
    }
  }
  new MutationObserver(online).observe(presence,{childList:true,subtree:true,characterData:true});
  online();stats.append(activity);head.append(stats);
  const stage=home.querySelector(".playStage184");
  stage.append(home.querySelector(".links78"));
  enablePractice269(home.querySelector("#homePreview184"));
}
function mount269(){
  const app=window.academyViews;
  const onHome=app?.current==="home";
  document.body.classList.toggle("gm-member",!!app?.current);
  document.body.classList.toggle("gm-member-home",onHome);
  if(onHome){
    styleHome269();
    setupClocks269();
    const theme=window.academyBoardTheme?.read();
    home.classList.toggle("wood269",theme?.theme==="grandmaster" && theme.boardChoice!=="player");
  }
}
window.addEventListener("visit",mount269);
window.addEventListener("academyReady",mount269);
window.addEventListener("pageshow",mount269);
window.addEventListener("identityChanged",mount269);
mount269();
