import {Chess, DEFAULT_POSITION} from "./assets/chess.mjs";
import {check119} from "./custom-rules119.mjs?v=119";

// Keep the element observed by appearance.js when switching between dialog views.
const board=(globalThis.academyViews ?? document).getElementById("customSetupBoard119");
const pieces="KQRBNPkqrbnp",glyphs="♔♕♖♗♘♙♚♛♜♝♞♟";
const names=["king","queen","rook","bishop","knight","pawn"];
const square=i=>"abcdefgh"[i%8]+(8-Math.floor(i/8));
const name=p=>p?(pieces.indexOf(p)<6?"White ":"Black ")+names[pieces.indexOf(p)%6]:"Empty";
const homes={K:[60,63],Q:[60,56],k:[4,7],q:[4,0]};

function node(parent,tag,text="",cls=""){
  const el=document.createElement(tag);
  el.textContent=text;el.className=cls;
  parent.append(el);
  return el;
}
function button(parent,text,click,cls=""){
  const el=node(parent,"button",text,cls);
  el.type="button";el.onclick=click;
  return el;
}
function select(parent,id,label,options,value){
  const el=node(node(parent,"label",label,"pick119"),"select");
  el.id=id;
  for(const [v,text] of options)el.add(new Option(text,v));
  el.value=value;
  return el;
}
function read(fen){
  const [placement,turn,rights,...tail]=fen.split(" ");
  const cells=placement.replaceAll("/","").replace(/[1-8]/g,n=>" ".repeat(+n)).split("").map(c=>c.trim());
  return {cells,turn,rights,tail:tail.join(" "),preset:fen===DEFAULT_POSITION?"standard":""};
}
function write({cells,turn,rights,tail}){
  const ranks=[];
  for(let i=0;i<64;i+=8)
    ranks.push(cells.slice(i,i+8).map(v=>v||".").join("").replace(/\.+/g,m=>String(m.length)));
  return [ranks.join("/"),turn,rights||"-",tail].join(" ");
}

export function setup119(root,{friends=[],fen,handle,side="w",seconds=0,invite,back}){
  let state=read(DEFAULT_POSITION),importError="";
  if(fen)try{state=read(check119(Chess,fen));}catch(e){importError=e.message;}
  let flip=side==="b",tool="move",from=-1,focus="e4",sending=false;
  const history=[];
  let orientation,previousPosition,checked;
  // Preserve the square buttons, keyboard focus and themed piece nodes between
  // edits. The orientation changes only the order of these same 64 buttons.
  const tiles=Array.from({length:64},(_,i)=>{
    const sq=square(i),cell=document.createElement("button");
    cell.type="button";
    cell.className="sq "+((Math.floor(i/8)+i)%2?"dark":"light");
    cell.dataset.square=sq;
    cell.onclick=()=>tap(i);
    node(cell,"span",sq,"coord");
    return {cell,sq,selected:false};
  });
  function text(el,value){
    if(!el.firstChild)el.append(document.createTextNode(value));
    else if(el.firstChild.data!==value)el.firstChild.data=value;
  }
  function pressed(b,on){
    const value=String(on);
    if(b.getAttribute("aria-pressed")!==value)b.setAttribute("aria-pressed",value);
  }
  const app=node(root,"div","","setup119"),grid=node(app,"div","","cols119");
  const editor=node(grid,"div","","editor119");
  const presets=node(editor,"div","","presets119");
  for(const [key,title] of [["standard","Standard"],["queen","Queen odds"],["knight","Knight odds"],["clear","Clear"]]){
    const b=button(presets,title,()=>preset(key));
    b.dataset.preset=key;
  }
  editor.append(board);board.hidden=false;
  board.setAttribute("role","group");
  board.setAttribute("aria-label","Starting position. Use the arrow keys to choose a square.");
  const hint=node(editor,"div","","hint119");
  hint.setAttribute("role","status");
  const palette=node(editor,"div","","palette119");
  const style=document.body.dataset.pieceStyle;
  const craft=Object.hasOwn(window.academyCraft||{},style);
  const vector=window.academyPiece&&(Object.hasOwn(window.academyFamilies||{},style) ||
    ["vector","vector2","heritage","etched","sculpt93"].includes(style));
  for(const [i,p] of [...pieces].entries()){
    const b=button(palette,"",()=>choose(p));
    b.dataset.piece=p;b.title="Place "+name(p);
    b.setAttribute("aria-label",b.title);
    if(window.academyPiece){
      const svg=window.academyPiece(i,style==="vector2",style==="heritage");
      // Gradients live in defs. Reference only the painted group.
      const art=svg.querySelector(":scope > g")||svg.firstElementChild;
      art.id="setupArt119-"+i;
      b.append(svg);
    }else b.textContent=glyphs[i];
  }
  // Reuse the palette's artwork. Changing a reference keeps the DOM stable,
  // so an edit doesn't trigger page-wide :has() checks for inserted SVG paths.
  for(const tile of tiles){
    const ns="http://www.w3.org/2000/svg";
    const slot=node(tile.cell,"span","","slot119");
    slot.setAttribute("aria-hidden","true");
    if(!vector){
      // Symbols and the rendered 3D set use the Academy's own renderer.
      slot.append(document.createTextNode(""));
      tile.show=p=>{
        slot.classList.toggle("piece-custom",!!p);
        if(!p)return;
        const i=pieces.indexOf(p);
        if(board.paintSetupPiece)board.paintSetupPiece(tile.cell,slot,i);
        else text(slot,glyphs[i]);
      };
      continue;
    }
    if(style==="etched")slot.style.filter="drop-shadow(1px 2px 0 #b08a43)";
    const svg=document.createElementNS(ns,"svg");
    svg.setAttribute("viewBox",craft?"0 0 45 45":"0 0 48 48");
    const group=document.createElementNS(ns,"g");
    const use=document.createElementNS(ns,"use");
    group.append(use);svg.append(group);slot.append(svg);
    tile.show=p=>{
      const i=p?pieces.indexOf(p):-1;
      slot.classList.toggle("piece-custom",i>=0);
      if(i<0)return;
      slot.dataset.original=i;
      slot.dataset.vector=style+i;
      if(style==="sculpt93")svg.dataset.sculpt=i;
      use.setAttribute("href","#setupArt119-"+i);
    };
  }
  const tools=node(editor,"div","","tools119");
  function addTool(key,title,click){
    const b=button(tools,title,click);
    b.dataset.tool=key;
    return b;
  }
  const move=addTool("move","Move",()=>choose("move"));
  const erase=addTool("erase","Erase",()=>choose("erase"));
  const undo=addTool("undo","Undo",()=>{
    if(history.length)restore(history.pop());
  });
  addTool("flip","Flip",()=>{flip=!flip;draw();});
  const issue=node(editor,"div");
  issue.id="issue119";issue.setAttribute("role","status");

  const options=node(grid,"div","","inviteOptions119");
  const friendOptions=friends.map(h=>[h,h]);
  friendOptions.unshift(["",friends.length?"Choose a friend":"No friends yet"]);
  const chosen=friends.find(h=>h.toLowerCase()===handle?.toLowerCase())||(friends.length===1?friends[0]:"");
  const friend=select(options,"friend119","Invite a friend",friendOptions,chosen);
  friend.disabled=!friends.length;
  friend.onchange=validate;
  const row=node(options,"div","","pair119");
  const colors=[["w","White"],["b","Black"]];
  const host=select(row,"hostSide119","You play",colors,side);
  const turn=select(row,"moveSide119","To move",colors,state.turn);
  host.onchange=()=>{
    flip=host.value==="b";
    if(["queen","knight"].includes(state.preset))restore(state);
    else draw();
  };
  turn.onchange=()=>edit({...state,turn:turn.value,tail:"- 0 1",preset:""});
  const clock=select(options,"clock119","Time per player",[0,180,300,600,900].map(s=>[s,s?s/60+" minutes":"Untimed"]),seconds);
  const castle=node(options,"div","","castle119");
  node(castle,"strong","Castling");
  node(castle,"span","Kingside");node(castle,"span","Queenside");
  const rights={};
  for(const key of "KQkq"){
    const color=key===key.toUpperCase()?"White":"Black";
    if(key.toUpperCase()==="K")node(castle,"span",color);
    const box=node(node(castle,"label"),"input");
    box.type="checkbox";box.dataset.right=key;
    box.setAttribute("aria-label",color+(key.toUpperCase()==="K"?" kingside":" queenside")+" castling");
    box.onchange=()=>edit({...state,rights:Object.keys(rights).filter(k=>rights[k].checked).join(""),preset:""});
    rights[key]=box;
  }

  const paste=node(options,"details");
  paste.id="paste119";
  node(paste,"summary","Position (FEN)");
  const field=node(paste,"textarea");
  field.id="fen119";field.spellcheck=false;field.autocapitalize="none";field.rows=3;field.maxLength=150;
  field.setAttribute("aria-label","Position in FEN notation");
  field.oninput=()=>{importError="";validate();};
  const fenActions=node(paste,"div","","pair119");
  button(fenActions,"Use board",()=>{importError="";field.value=write(state);validate();});
  button(fenActions,"Load FEN",()=>{
    try{
      const next=read(check119(Chess,field.value.trim().replace(/\s+/g," ")));
      tool="move";edit(next);paste.open=false;
    }catch(e){importError=e.message;validate();}
  }).id="loadFen119";
  const note=node(options,"div","","note119");
  const actions=node(options,"div","","actions119");
  button(actions,"Back",back);
  const send=button(actions,"Send invitation",async()=>{
    if(sending||send.disabled)return;
    const normalized=validate();
    if(!normalized)return;
    sending=true;app.inert=true;send.disabled=true;send.textContent="Sending…";
    try{
      await invite({handle:friend.value,fen:normalized,side:host.value,seconds:Number(clock.value)});
    }finally{
      sending=false;app.inert=false;send.textContent="Send invitation";validate();
    }
  });
  send.id="send119";send.setAttribute("aria-describedby","issue119");

  function preset(key){
    const next=read(DEFAULT_POSITION);
    if(key==="clear"){next.cells.fill("");next.rights="";}
    next.preset=key;
    tool="move";edit(next);
  }
  function edit(next){
    history.push(state);
    if(history.length>100)history.shift();
    restore(next);
  }
  function restore(next){
    state=next;from=-1;importError="";
    // Undo only changes the position. Odds always apply to the current host.
    if(state.preset==="queen"||state.preset==="knight"){
      state.cells=read(DEFAULT_POSITION).cells;
      state.cells[(host.value==="w"?56:0)+(state.preset==="queen"?3:1)]="";
    }
    for(const key of Object.keys(rights)){
      const [king,rook]=homes[key];
      const white=key===key.toUpperCase();
      const missing=state.cells[king]!== (white?"K":"k") || state.cells[rook]!== (white?"R":"r");
      rights[key].disabled=missing;
      rights[key].checked=!missing&&state.rights.includes(key);
    }
    state.rights=Object.keys(rights).filter(k=>rights[k].checked).join("");
    turn.value=state.turn;
    field.value=write(state);
    validate();draw();
  }
  function choose(next){
    if(tool===next&&from===-1)return;
    tool=next;from=-1;draw();
  }
  function tap(i){
    focus=square(i);
    if(tool==="move"&&(from===-1||from===i)){
      from=from===-1&&state.cells[i]?i:-1;
      draw();return;
    }
    const cells=state.cells.slice();
    if(tool==="move"){
      cells[i]=cells[from];cells[from]="";
    }else if(tool==="erase"){
      if(!cells[i])return;
      cells[i]="";
    }else{
      if(cells[i]===tool)return;
      if((tool==="K"||tool==="k")&&cells.includes(tool))cells[cells.indexOf(tool)]="";
      cells[i]=tool;
    }
    edit({cells,rights:state.rights,turn:state.turn,tail:"- 0 1",preset:""});
  }
  // A new tool, selection, friend or keystroke in the FEN input does not
  // change the position. Keep its validation result until the board changes.
  function inspect(current){
    let normalized="",problem="";
    const invalid=state.cells.map((p,i)=>p.toLowerCase()==="p"&&(i<8||i>=56));
    if(!state.cells.includes("K")||!state.cells.includes("k")){
      const missing=[..."Kk"].filter(k=>!state.cells.includes(k)).map(name);
      problem="Place the "+missing.join(" and the ")+".";
    }else if(invalid.includes(true))problem="Move pawns off the first and last ranks.";
    else try{normalized=check119(Chess,current);}catch(e){
      problem=e.message;
      const position=new Chess(current);
      const waiting=state.cells.indexOf(state.turn==="w"?"k":"K");
      if(position.isAttacked(square(waiting),state.turn))invalid[waiting]=true;
      else if(position.isCheckmate()||position.isStalemate())invalid[state.cells.indexOf(state.turn==="w"?"K":"k")]=true;
    }
    return {normalized,problem,invalid};
  }
  function validate(){
    const current=write(state),pending=field.value!==current;
    if(current!==previousPosition){
      checked=inspect(current);
      previousPosition=current;
    }
    const editing=importError||pending;
    if(editing){
      if(paste.nextSibling!==issue)paste.after(issue);
    }else if(issue.parentNode!==editor)editor.append(issue);
    const problem=importError||(pending?"Load the FEN or choose Use board before inviting.":checked.problem);
    text(issue,problem);
    issue.classList.toggle("empty119",!problem);
    text(note,!friends.length?"Add a friend to send an invitation.":
      !friend.value?"Choose a friend to invite to this private, unrated game.":
      "Private, unrated game. Your friend can preview the board before accepting.");
    const normalized=editing?"":checked.normalized;
    const disabled=sending||!normalized||!friend.value;
    if(send.disabled!==disabled)send.disabled=disabled;
    return normalized;
  }
  function draw(){
    const empty=String(history.length===0);
    if(undo.getAttribute("aria-disabled")!==empty)undo.setAttribute("aria-disabled",empty);
    for(const b of presets.children)pressed(b,b.dataset.preset===state.preset);
    for(const b of [...palette.children,move,erase])pressed(b,(b.dataset.piece||b.dataset.tool)===tool);
    text(hint,tool==="erase"?"Tap any piece to remove it.":
      tool!=="move"?name(tool)+" selected. Tap a square to place it.":
      from!==-1?"Move "+name(state.cells[from])+" from "+square(from)+" to another square.":
      state.preset==="queen"||state.preset==="knight"?"You start without your "+state.preset+".":
      "Tap a piece to move it or pick one below.");
    if(orientation!==flip){
      const refocus=board.contains(document.activeElement);
      const order=tiles.map(t=>t.cell);
      board.replaceChildren(...(flip?order.reverse():order));
      orientation=flip;
      if(refocus)tiles.find(t=>t.sq===focus).cell.focus({preventScroll:true});
    }
    const {invalid}=checked;
    for(let i=0;i<64;i++){
      const tile=tiles[i],{cell,sq}=tile,p=state.cells[i],selected=from===i;
      const tab=sq===focus?0:-1;
      if(cell.tabIndex!==tab)cell.tabIndex=tab;
      if(tile.invalid!==invalid[i]){
        if(invalid[i])cell.setAttribute("aria-invalid","true");
        else if(tile.invalid)cell.removeAttribute("aria-invalid");
        tile.invalid=invalid[i];
      }
      if(tile.piece===p&&tile.selected===selected)continue;
      if(tile.piece!==p){
        tile.show(p);
        cell.classList.toggle("white",!!p&&p===p.toUpperCase());
        cell.classList.toggle("black",!!p&&p===p.toLowerCase());
        tile.piece=p;
      }
      tile.selected=selected;
      cell.classList.toggle("selected",selected);
      cell.setAttribute("aria-label",sq+" "+name(p)+(selected?", selected":""));
    }
  }
  board.onkeydown=e=>{
    const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8}[e.key];
    if(!step)return;
    const i=Array.prototype.indexOf.call(board.children,e.target);
    if(i<0)return;
    e.preventDefault();
    const next=board.children[i+step];
    if(!next||(step===-1&&i%8===0)||(step===1&&i%8===7))return;
    e.target.tabIndex=-1;next.tabIndex=0;next.focus();focus=next.dataset.square;
  };
  const initialError=importError;
  restore(state);
  if(initialError){
    paste.open=true;field.value=fen;importError=initialError;validate();
  }
}
