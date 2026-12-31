// Guest games never acquire an online seat or write member progress.
import { Chess } from "./assets/chess.mjs";
import { premoves } from "./premove.js?v=238";
import { liveInput } from "./live-input.js?v=238";

export function practice({root,fill,openPreview,trigger,line}){
  const dialog=document.createElement("dialog");
  dialog.id="practice227";
  dialog.setAttribute("aria-labelledby","practiceTitle227");
  dialog.dir="ltr";
  dialog.lang="en";
  dialog.innerHTML=`
    <div class="guestRow"><h2 id="practiceTitle227"></h2><button aria-label="Close">×</button></div>
    <div class="guestRow">
      <select aria-label="Opponent"><option value="bot">Crownforge</option><option value="local">Two players on this device</option></select>
      <button data-reset>Reset</button>
    </div>
    <div class="diagram86" role="group" aria-label="Chessboard"></div>
    <div class="guestRow"><span role="status"></span><button type="button" data-draw-for="guestBoard233" aria-pressed="false">Draw arrow</button><button data-undo>Undo</button></div>
    <div class="promote227" hidden>Promote to </div>`;
  const board=dialog.querySelector(".diagram86"), mode=dialog.querySelector("select");
  const status=dialog.querySelector('[role="status"]'), promote=dialog.querySelector(".promote227");
  const undo=dialog.querySelector("[data-undo]");
  board.id="guestBoard233";
  const appearance=document.createElement("button");
  appearance.type="button";appearance.dataset.appearance233="";appearance.textContent="⚙";
  appearance.setAttribute("aria-label","Board, Pieces & Sound");
  mode.after(appearance);
  const game=new Chess(), names={p:"pawn",k:"king",q:"queen",b:"bishop",n:"knight",r:"rook"};
  const side=line?.black?"b":"w";
  dialog.querySelector("h2").textContent=line?.name||"Casual game";
  const lifetime=new AbortController(), {signal}=lifetime;
  const pre=premoves(board,{signal});
  const waiting=()=>mode.value==="bot"&&game.turn()!==side&&!game.isGameOver();
  const ply=()=>2*game.moveNumber()+Number(game.turn()==="b");
  let worker,timer,start,selected="",pending,focus="e2",pickup;
  function cancel(){
    clearTimeout(timer);
    worker?.terminate();
    worker=null;
  }
  function reset(){
    cancel();
    abortPickup();
    pre.clear();
    game.reset();
    if(line)game.loadPgn(line.pgn);
    start=game.history().length;
    selected="";
    focus=side==="w"?"e2":"e7";
    draw();
    reply();
  }
  // Keep the cells and unchanged SVGs mounted when a reply arrives mid-drag.
  function updatePiece(cell,piece){
    const key=piece?(piece.color==="w"?piece.type.toUpperCase():piece.type):"";
    const signature=key+(document.body.dataset.pieceStyle||"");
    if(cell.dataset.signature===signature)return;
    cell.dataset.signature=signature;
    cell.querySelector("svg")?.remove();
    if(key)cell.prepend(window.academyPiece("KQRBNPkqrbnp".indexOf(key)));
  }
  dialog.addEventListener("close",e=>{
    if(e.target.id==="appearance233")
      for(const cell of board.children)updatePiece(cell,game.get(cell.dataset.at));
  },true);
  function draw(restore=false,message=""){
    pending=null;
    promote.hidden=true;
    const last=game.history({verbose:true}).at(-1);
    const moves=selected?game.moves({square:selected,verbose:true}):[];
    if(!board.children.length){
      fill(board,"8/8/8/8/8/8/8/8","",side==="b");
      for(const cell of board.children){
        const button=document.createElement("button");
        button.type="button";
        button.onclick=e=>{
          // Native pointer releases are handled once by liveInput. Keep
          // keyboard activation and Chessground's synchronous .click().
          if(!window.PointerEvent||(!e.pointerType&&!e.detail&&!e.sourceCapabilities?.firesTouchEvents))tap(cell.dataset.at);
        };
        cell.append(button);
      }
    }
    const turn=game.turn()==="w"?"White":"Black";
    status.textContent=message||(game.isCheckmate()?"Checkmate · "+(turn==="White"?"Black":"White")+" wins":
      game.isStalemate()?"Stalemate":game.isDraw()?"Draw":turn+" to move"+(game.inCheck()?" · Check":""));
    undo.disabled=game.history().length<=start;
    for(const cell of board.children){
      const square=cell.dataset.at,piece=game.get(square),button=cell.querySelector("button");
      updatePiece(cell,piece);
      cell.classList.toggle("last86",last?.from===square||last?.to===square);
      const legal=moves.some(move=>move.to===square);
      button.tabIndex=square===focus?0:-1;
      button.setAttribute("aria-label",square+(piece?" "+(piece.color==="w"?"white ":"black ")+names[piece.type]:" empty")+(legal?", legal move":""));
      button.setAttribute("aria-pressed",String(square===selected));
      button.classList.toggle("target227",legal);
    }
    const thinking=waiting();
    pre.waiting(thinking);
    window.ground233?.(board,game,side==="b",last,{locked:game.isGameOver(),passthrough:thinking||!!pickup,selected});
    if(restore)board.querySelector('[tabindex="0"]').focus({preventScroll:true});
  }
  function tap(square){
    if(!dialog.open||game.isGameOver()||pending)return;
    focus=square;
    if(waiting())return pre.tap(game,side,square,ply()+1);
    const move=selected&&game.moves({square:selected,verbose:true}).find(m=>m.to===square);
    if(move?.promotion){
      pending={from:selected,to:square};
      promote.hidden=false;
      promote.querySelector("button").focus();
    }else if(move)play(move.lan);
    else{
      selected=game.get(square)?.color===game.turn()&&selected!==square?square:"";
      draw(true);
    }
  }
  const abortPickup=liveInput(board,{
    signal,
    press(square){
      if(!dialog.open||pending||game.isGameOver()||board.classList.contains("under233"))return;
      const thinking=waiting(),piece=game.get(square);
      const own=piece?.color===(thinking?side:game.turn());
      // Hiding the premove controls after the bot replies would recenter
      // the dialog, shifting the release square beneath a held finger.
      if(thinking)dialog.style.minHeight=dialog.getBoundingClientRect().height+"px";
      return pickup={square,own,thinking,ply:ply(),piece:piece?.type,source:pre.source()};
    },
    release(start,end){
      dialog.style.minHeight="";
      pickup=null;
      if(!dialog.open||game.isGameOver()||pending)return;
      // Only the same surviving piece or its still-selected destination may
      // complete a gesture across one confirmed reply. Recheck legality in tap.
      if(start.ply!==ply()){
        const piece=game.get(start.square);
        if(!start.thinking||start.ply+1!==ply()||waiting()||
            !(start.own?piece?.color===side&&piece.type===start.piece:start.source&&selected===start.source)){
          draw();
          return;
        }
      }
      if(start.own&&start.square!==end){
        if(waiting()){
          pre.clear();
          pre.tap(game,side,start.square,ply()+1);
          pre.tap(game,side,end,ply()+1,true);
          return;
        }
        selected=start.square;
      }
      tap(end);
    },
    cancel(){
      dialog.style.minHeight="";
      const rerender=pickup&&!waiting();
      pickup=null;
      if(rerender&&dialog.open&&!pending)draw();
    }
  });
  function play(move){
    const played=game.move(move);
    window.academySound?.move(played);
    selected="";
    draw(true);
    reply();
  }
  function fallback(){
    cancel();
    abortPickup();
    mode.value="local";
    selected="";
    draw(false,"Crownforge unavailable. Continue with two players or reset.");
  }
  function reply(){
    if(mode.value!=="bot"||game.turn()===side||game.isGameOver())return;
    status.textContent="Crownforge is thinking…";
    try{
      const task=new Worker("./src/engine/practiceWorker.js",{type:"module"});
      worker=task;
      task.onerror=()=>{if(worker===task)fallback();};
      timer=setTimeout(fallback,15000);
      task.onmessage=({data})=>{
        if(worker!==task||!dialog.open)return;
        cancel();
        if(!game.moves({verbose:true}).some(m=>m.lan===data))return fallback();
        const source=pre.source();
        const response=game.move(data);
        window.academySound?.move(response);
        const queued=pre.take(game,side,ply(),response);
        if(queued){
          abortPickup();
          return play(queued.lan);
        }
        selected=source&&!game.isGameOver()&&game.get(source)?.color===side?source:"";
        draw(board.contains(document.activeElement));
      };
      task.postMessage({fen:game.fen(),history:game.history({verbose:true}).map(m=>m.before)});
    }catch{fallback();}
  }
  for(const key of ["q","r","b","n"]){
    const button=document.createElement("button");
    button.textContent=names[key];
    button.onclick=()=>{if(pending)play({...pending,promotion:key});};
    promote.append(button);
  }
  board.onkeydown=e=>{
    const i=[...board.children].indexOf(e.target.parentElement);
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowDown:8,ArrowUp:-8}[e.key];
    if(!delta||i<0)return;
    e.preventDefault();
    if(Math.abs(delta)===1 && (i%8+delta<0||i%8+delta>7))return;
    const cell=board.children[i+delta];
    if(!cell)return;
    focus=cell.dataset.at;
    e.target.tabIndex=-1;
    const button=cell.querySelector("button");
    button.tabIndex=0;
    button.focus();
  };
  undo.onclick=()=>{
    cancel();
    abortPickup();
    pre.clear();
    if(game.history().length>start)game.undo();
    if(mode.value==="bot"&&game.turn()!==side&&game.history().length>start)game.undo();
    selected="";
    draw();
    reply();
  };
  mode.onchange=reset;
  dialog.querySelector("[data-reset]").onclick=reset;
  dialog.querySelector('[aria-label="Close"]').onclick=()=>dialog.close();
  root.append(dialog);
  openPreview(dialog,trigger,()=>{
    cancel();
    lifetime.abort();
    window.ground233?.(board,null);
    dialog.remove();
  });
  reset();
}
