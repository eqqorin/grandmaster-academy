import {Chess} from "./assets/chess.mjs";
import {parsePGN,generatePGN,playVariation,sequence} from "./match-pgn.mjs";

export function replay(pgn,ply,flipped=false){
  const original=parsePGN(pgn);
  let tree=original, current, selected, choices=new Map();
  const dialog=document.createElement("dialog");
  dialog.setAttribute("aria-label","Game replay");
  dialog.dir="ltr";
  dialog.style.cssText="width:min(94vw,940px);max-height:94dvh;overflow:auto;padding:16px;background:var(--ui-panel,#17242b);color:var(--ui-text,#f5f7fa);border:1px solid #8886;border-radius:14px";
  dialog.innerHTML=`
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
      <strong>Game replay</strong><button aria-label="Close">Close</button>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px">
      <div>
        <div class="board" style="width:min(100%,60dvh);aspect-ratio:1;margin:auto;position:relative"></div>
        <div style="display:flex;justify-content:center;gap:5px;margin:10px 0">
          <button>Start</button><button>Back</button><button>Next</button><button>End</button>
        </div>
      </div>
      <div style="min-width:0">
        <strong aria-live="polite"></strong>
        <div role="group" aria-label="Moves" style="max-height:28dvh;overflow:auto;margin:10px 0;overflow-wrap:anywhere"></div>
        <label>Try a move <select aria-label="Variation move"></select></label>
        <button>Add move</button>
        <details style="margin-top:14px"><summary>Import or export PGN</summary>
          <textarea aria-label="Paste PGN" placeholder="Paste a single game" rows="4" style="width:100%"></textarea>
          <button>Load PGN</button><button>Export PGN</button><button>Original game</button>
        </details>
        <div role="alert"></div>
      </div>
    </div>`;
  const [close,start,back,next,end,add,load,save,reset]=dialog.querySelectorAll("button");
  const board=dialog.querySelector(".board"), list=dialog.querySelector('[role="group"]');
  const select=dialog.querySelector("select"), error=dialog.querySelector('[role="alert"]');
  const buttons=new Map();
  const forward=n=>choices.get(n)||n.children[0];
  function drawList(){
    buttons.clear();
    const fragment=document.createDocumentFragment();
    fragment.append(tree.root.notes.join(" "));
    let group=fragment;
    for(const n of sequence(tree.root.children[0])){
      if(n==="("){
        const branch=document.createElement("div");
        branch.style.cssText="border-left:2px solid #629f91;padding-left:6px;margin:4px 0";
        group.append(branch);
        group=branch;
      }else if(n===")") group=group.parentNode;
      else{
        const b=document.createElement("button");
        b.textContent=n.label;
        b.style.cssText="min-height:38px;padding:5px 8px;margin:2px";
        b.onclick=()=>jump(n);
        group.append(n.before.join(" "),b,n.notes.join(" "));
        buttons.set(n,b);
      }
    }
    fragment.append(" "+tree.tags.get("Result"));
    list.replaceChildren(fragment);
  }
  function jump(n){
    current=n;
    for(let p=n;p.parent;p=p.parent) choices.set(p.parent,p);
    const position=new Chess(n.fen);
    const squares=position.board().flat();
    if(flipped) squares.reverse();
    board.style.display="grid";
    board.style.gridTemplateColumns="repeat(8,1fr)";
    board.style.containerType="inline-size";
    board.replaceChildren(...squares.map((p,i)=>{
      const cell=document.createElement("span");
      cell.className="sq "+((i+(i>>3))%2?"dark":"light");
      cell.style.cssText="display:grid;place-items:center;font-size:10cqi;line-height:1";
      if(p){
        const index=(p.color==="w"?0:6)+"kqrbnp".indexOf(p.type);
        const piece=window.academyPiece?.(index);
        if(piece){
          piece.style.cssText="width:94%;height:94%;position:absolute";
          cell.style.position="relative";
          cell.append(piece);
        }else cell.textContent=String.fromCodePoint(9812+index);
        cell.classList.add(p.color==="w"?"white":"black");
      }
      return cell;
    }));
    window.ground233?.(board,position,flipped,n.move,{locked:true});
    dialog.querySelector("[aria-live]").textContent=n.label||"Starting position";
    if(selected){
      selected.removeAttribute("aria-current");
      selected.style.outline="";
    }
    selected=buttons.get(n);
    if(selected){
      selected.setAttribute("aria-current","step");
      selected.style.outline="2px solid #39ba95";
      const r=selected.getBoundingClientRect(), box=list.getBoundingClientRect();
      if(r.top<box.top || r.bottom>box.bottom) list.scrollTop+=r.top-box.top-box.height/2;
    }
    start.disabled=back.disabled=!n.parent;
    next.disabled=end.disabled=!forward(n);
    const moves=position.moves().sort();
    select.replaceChildren(...moves.map(s=>new Option(s,s)));
    add.disabled=select.disabled=!moves.length;
    error.textContent="";
  }
  function show(game,index){
    tree=game;
    choices.clear();
    drawList();
    let target=game.root;
    while(index-->0 && target.children.length) target=target.children[0];
    jump(target);
  }
  close.onclick=()=>dialog.close();
  start.onclick=()=>jump(tree.root);
  back.onclick=()=>jump(current.parent);
  next.onclick=()=>jump(forward(current));
  end.onclick=()=>{
    let n=current;
    while(forward(n)) n=forward(n);
    jump(n);
  };
  add.onclick=()=>{
    if(buttons.size>=4096){error.textContent="Move limit reached.";return}
    const child=playVariation(current,select.value);
    drawList();
    jump(child);
  };
  load.onclick=()=>{
    try{show(parsePGN(dialog.querySelector("textarea").value),0)}
    catch(e){error.textContent=e.message}
  };
  reset.onclick=()=>show(parsePGN(pgn),ply);
  save.onclick=()=>{
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([generatePGN(tree)],{type:"application/x-chess-pgn"}));
    a.download="academy-analysis.pgn";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  const controller=new AbortController();
  window.addEventListener("visit",()=>dialog.close(),{signal:controller.signal});
  dialog.onclose=()=>{
    controller.abort();
    window.ground233?.(board,null);
    dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
  show(original,ply);
}