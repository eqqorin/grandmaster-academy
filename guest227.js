// Guest games never acquire an online seat or write member progress.
import { Chess } from "./assets/chess.mjs";

export function practice({root,fill,openPreview,trigger,line}){
  const dialog=document.createElement("dialog");
  dialog.id="practice227";
  dialog.setAttribute("aria-labelledby","practiceTitle227");
  dialog.dir="ltr";
  dialog.lang="en";
  dialog.innerHTML=`
    <div class="guestRow"><h2 id="practiceTitle227"></h2><button aria-label="Close">×</button></div>
    <div class="guestRow">
      <select aria-label="Opponent"><option value="bot">Practice bot</option><option value="local">Two players on this device</option></select>
      <button data-reset>Reset</button>
    </div>
    <div class="diagram86" role="group" aria-label="Chessboard"></div>
    <div class="guestRow"><span role="status"></span><button data-undo>Undo</button></div>
    <div class="promote227" hidden>Promote to </div>`;
  const board=dialog.querySelector(".diagram86"), mode=dialog.querySelector("select");
  const status=dialog.querySelector('[role="status"]'), promote=dialog.querySelector(".promote227");
  const undo=dialog.querySelector("[data-undo]");
  board.id="guestBoard233";
  const appearance=document.createElement("button");
  appearance.type="button";appearance.dataset.appearance233="";appearance.textContent="⚙";
  appearance.setAttribute("aria-label","Board & Sound Appearance");
  mode.after(appearance);
  const game=new Chess(), names={p:"pawn",k:"king",q:"queen",b:"bishop",n:"knight",r:"rook"};
  const side=line?.black?"b":"w";
  dialog.querySelector("h2").textContent=line?.name||"Casual game";
  let worker,timer,start,selected="",pending,focus="e2";
  function cancel(){
    clearTimeout(timer);
    worker?.terminate();
    worker=null;
  }
  function reset(){
    cancel();
    game.reset();
    if(line)game.loadPgn(line.pgn);
    start=game.history().length;
    selected="";
    focus=side==="w"?"e2":"e7";
    draw();
    reply();
  }
  function draw(restore=false){
    pending=null;
    promote.hidden=true;
    const last=game.history({verbose:true}).at(-1);
    const moves=selected?game.moves({square:selected,verbose:true}):[];
    fill(board,game.fen().split(" ")[0],last?last.from+last.to:"",side==="b");
    const turn=game.turn()==="w"?"White":"Black";
    status.textContent=game.isCheckmate()?"Checkmate · "+(turn==="White"?"Black":"White")+" wins":
      game.isStalemate()?"Stalemate":game.isDraw()?"Draw":turn+" to move"+(game.inCheck()?" · Check":"");
    undo.disabled=game.history().length<=start;
    for(const cell of board.children){
      const square=cell.dataset.at,piece=game.get(square),button=document.createElement("button");
      const legal=moves.some(move=>move.to===square);
      button.tabIndex=square===focus?0:-1;
      button.setAttribute("aria-label",square+(piece?" "+(piece.color==="w"?"white ":"black ")+names[piece.type]:" empty")+(legal?", legal move":""));
      button.setAttribute("aria-pressed",String(square===selected));
      if(legal)button.className="target227";
      button.onclick=()=>{
        if(worker||game.isGameOver()||pending)return;
        focus=square;
        const move=moves.find(m=>m.to===square);
        if(move?.promotion){
          pending={from:selected,to:square};
          promote.hidden=false;
          promote.querySelector("button").focus();
        }else if(move)play(move.lan);
        else{
          selected=piece?.color===game.turn() && selected!==square?square:"";
          draw(true);
        }
      };
      cell.append(button);
    }
    window.ground233?.(board,game,side==="b",last,{locked:game.isGameOver() || (mode.value==="bot" && game.turn()!==side)});
    if(restore)board.querySelector('[tabindex="0"]').focus({preventScroll:true});
  }
  function play(move){
    const played=game.move(move);
    window.academySound?.move(played);
    selected="";
    draw(true);
    reply();
  }
  function fallback(){
    cancel();
    mode.value="local";
    status.textContent="Bot unavailable. Continue with two players or reset.";
  }
  function reply(){
    if(mode.value!=="bot"||game.turn()===side||game.isGameOver())return;
    status.textContent="Bot thinking…";
    try{
      const task=new Worker("./practice-bot139.js?v=177",{type:"module"});
      worker=task;
      task.onerror=()=>{if(worker===task)fallback();};
      timer=setTimeout(fallback,15000);
      task.onmessage=({data})=>{
        if(worker!==task||!dialog.open)return;
        cancel();
        if(!game.moves({verbose:true}).some(m=>m.lan===data))return fallback();
        const response=game.move(data);
        window.academySound?.move(response);
        draw(board.contains(document.activeElement));
      };
      task.postMessage({fen:game.fen(),style:"guardian"});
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
  openPreview(dialog,trigger,()=>{cancel();dialog.remove();});
  reset();
}
