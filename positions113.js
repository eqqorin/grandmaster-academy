import { Chess, DEFAULT_POSITION, validateFen } from "./assets/chess.mjs";

const types = "kqrbnp", names = ["king","queen","rook","bishop","knight","pawn"];
const tokens = "KQRBNPkqrbnp", icons = "♔♕♖♗♘♙♚♛♜♝♞♟";
const square = i => "abcdefgh"[i%8]+(8-Math.floor(i/8));
const pieceName = value => value ? (value===value.toUpperCase()?"White ":"Black ")+names[types.indexOf(value.toLowerCase())] : "Empty";
const side = game => game.turn()==="w"?"White":"Black";
const turnLabel = game => game.isCheckmate()?"Checkmate":game.isStalemate()?"Stalemate":side(game)+" to move";
const exportFen = game => game.fen({forceEnpassantSquare:true});
const squares = game => game.board().flat().map(p=>p?(p.color==="w"?p.type.toUpperCase():p.type):"");
const format = /^([prnbqkPRNBQK1-8]{1,8}\/){7}[prnbqkPRNBQK1-8]{1,8} [wb] (-|[KQkq]{1,4}) (-|[a-h][36]) [0-9]{1,6} [1-9][0-9]{0,5}$/;

// The same checks guard the composer and every position received in chat.
function parse(fen){
  if(typeof fen!=="string" || fen.length>100 || !format.test(fen))throw Error("Use a complete six-field FEN.");
  const valid=validateFen(fen);
  if(!valid.ok)throw Error(valid.error.replace(/^Invalid FEN: /,"Check the position. "));
  const game=new Chess(fen);
  const [placement,,rights,ep]=fen.split(" ");
  const opponent=game.turn()==="w"?"b":"w";
  if(game.isAttacked(game.findPiece({color:opponent,type:"k"})[0],game.turn()))
    throw Error("Only the side to move can be in check.");
  for(const color of ["w","b"]){
    const pieces=placement.replace(color==="w"?/[^A-Z]/g:/[^a-z]/g,"").toLowerCase();
    const count=t=>pieces.split(t).length-1;
    const extra=["q","r","b","n"].reduce((n,t)=>n+Math.max(0,count(t)-(t==="q"?1:2)),0);
    if(pieces.length>16||count("p")+extra>8)throw Error("Too many pieces or pawns for one side.");
    const rank=color==="w"?"1":"8";
    const home=(file,type)=>game.get(file+rank)?.type===type && game.get(file+rank)?.color===color;
    for(const right of color==="w"?"KQ":"kq"){
      if(rights.includes(right)&&(!home("e","k")||!home(right.toLowerCase()==="k"?"h":"a","r")))
        throw Error("Castling rights require the king and rook on their starting squares.");
    }
  }
  if(new Set(rights).size!==rights.length)throw Error("Remove duplicate castling rights.");
  if(ep!=="-"){
    const file=ep[0],pawn=game.get(file+(opponent==="w"?"4":"5"));
    if(game.get(ep)||game.get(file+(opponent==="w"?"2":"7"))||pawn?.color!==opponent||pawn.type!=="p")
      throw Error("Check the en passant square.");
  }
  return game;
}
function node(root,tag,text="",cls=""){
  const n=document.createElement(tag);
  n.className=cls;
  n.textContent=text;
  root?.append(n);
  return n;
}
function button(root,text,action,cls=""){
  const b=node(root,"button",text,cls);
  b.type="button";b.onclick=action;
  return b;
}
function artwork(cell,token){
  if(!token)return;
  const ix=tokens.indexOf(token), style=document.body.dataset.pieceStyle;
  if(window.academyPiece)cell.append(window.academyPiece(ix,style==="vector2",style==="heritage"));
  else cell.textContent=icons[ix];
}

// One button opens the playable board. No nested buttons or executable markup.
export function positionCard113({ref}){
  const card=button(null,"",()=>open(ref,false),"posCard113");
  let game;
  try{game=parse(ref);}catch{
    card.textContent="Position unavailable";card.disabled=true;return card;
  }
  const mini=node(card,"span","","posMini113");
  mini.setAttribute("aria-hidden","true");
  const cells=squares(game);
  if(game.turn()==="b")cells.reverse();
  for(const piece of cells)artwork(node(mini,"span"),piece);
  const label=turnLabel(game);
  node(card,"span",label+"  ↗","posLabel113");
  card.setAttribute("aria-label","Explore chess position. "+label+".");
  return card;
}
const dialog=document.getElementById("pos113")||node(document.body,"dialog");
const board=document.getElementById("posBoard113")||node(dialog,"div","","board");
dialog.id="pos113";board.id="posBoard113";
dialog.setAttribute("aria-labelledby","posTitle113");
board.setAttribute("role","group");
board.setAttribute("aria-label","Chessboard. Move with arrow keys and select with Enter.");
// Keep the board a single Tab stop. Direction follows the displayed orientation.
board.onkeydown=e=>{
  const step={ArrowDown:8,ArrowUp:-8,ArrowLeft:-1,ArrowRight:1}[e.key];
  if(!step||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  const i=Array.prototype.indexOf.call(board.children,e.target);
  if(i<0)return;
  e.preventDefault();
  const next=board.children[i+step];
  if(!next||(step===-1&&i%8===0)||(step===1&&i%8===7))return;
  e.target.tabIndex=-1;next.tabIndex=0;next.focus();
};
let busy=false;
for(const event of ["identityChanged","liveStart","pagehide"])window.addEventListener(event,()=>{if(dialog.open)dialog.close();});
export function pickPosition113(){return open(DEFAULT_POSITION,true);}

function open(initial,creating){
  if(window.inMatch||busy)return Promise.resolve(null);
  let game=parse(initial),base=initial,black=game.turn()==="b",result=null;
  let from="",last=null,draft=null,brush="K",redo=[],history=[];
  busy=true;
  dialog.replaceChildren();
  const row=(parent=dialog)=>node(parent,"div","","posRow113");
  const heading=row();
  node(heading,"h2",creating?"Share a position":"Explore position").id="posTitle113";
  const close=button(heading,"×",()=>dialog.close(),"posClose113");
  close.setAttribute("aria-label","Close position");
  const bar=row();
  const turn=node(bar,"strong");
  button(bar,"Flip board",()=>{black=!black;draw();});
  dialog.append(board);
  const note=node(dialog,"p");
  note.setAttribute("role","status");
  const promote=row();
  const controls=row();
  const undo=button(controls,"Undo",()=>{
    redo.push(history.pop());game.undo();last=history.at(-1);draw();
  });
  const forward=button(controls,"Redo",()=>play(redo.pop(),true));
  button(controls,"Reset",()=>load(base));
  const setup=node(dialog,"div","","posSetup113");
  setup.hidden=true;
  const tools=node(dialog,"div","","posTools113");
  const options=row(tools);
  const fenBox=node(tools,"div","","posFen113");
  fenBox.hidden=true;
  const field=node(fenBox,"textarea");
  field.setAttribute("aria-label","Chess position in FEN notation");
  field.spellcheck=false;field.rows=3;field.maxLength=150;
  field.autocapitalize="none";
  const fenActions=row(fenBox);
  const fenError=node(fenBox,"p");
  fenError.setAttribute("role","alert");
  const share=creating?button(dialog,"Share position",()=>{
    try{
      const ref=exportFen(game);
      parse(ref);
      result={kind:"position",ref,body:"Chess position"};
      dialog.close();
    }catch(e){note.textContent=e.message;}
  },"posSend113"):null;
  if(creating)button(options,"Set up board",edit);
  const fenToggle=button(options,creating?"Paste FEN":"Show FEN",()=>{
    if(!fenBox.hidden)return hideFen();
    fenError.textContent="";
    field.value=exportFen(game);
    fenBox.hidden=false;
    controls.hidden=true;
    if(share)share.hidden=true;
    fenToggle.setAttribute("aria-expanded","true");
    field.focus();field.select();
  });
  fenToggle.setAttribute("aria-expanded","false");
  function hideFen(){
    fenBox.hidden=true;fenToggle.setAttribute("aria-expanded","false");
    controls.hidden=!!draft;
    if(share)share.hidden=!!draft;
  }
  if(creating)button(fenActions,"Load position",()=>{
    try{
      const next=parse(field.value.trim().replace(/\s+/g," "));
      black=next.turn()==="b";
      load(exportFen(next));
    }catch(e){fenError.textContent=e.message;}
  });
  field.readOnly=!creating;
  if(!creating)button(fenActions,"Select FEN",()=>{field.focus();field.select();});
  button(fenActions,"Close",hideFen);
  function load(fen){
    game=parse(fen);base=fen;
    history=[];redo=[];last=null;
    draft=null;draw();
  }
  function play(move,repeating=false){
    last=game.move({from:move.from,to:move.to,promotion:move.promotion});
    history.push(last);
    if(!repeating)redo=[];
    draw();
  }
  function tap(i,choices){
    const target=square(i);
    if(draft){
      if(brush.toLowerCase()==="k"&&draft.includes(brush))draft[draft.indexOf(brush)]="";
      draft[i]=brush;
      draw();return;
    }
    const next=choices.filter(move=>move.to===target);
    if(next.length===1)return play(next[0]);
    if(next.length>1){
      promote.replaceChildren();
      note.textContent="Choose your promotion.";
      for(const move of next)button(promote,names[types.indexOf(move.promotion)],()=>play(move));
      promote.firstChild.focus({preventScroll:true});return;
    }
    draw(target!==from&&game.get(target)?.color===game.turn()?target:"");
  }
  function draw(selected=""){
    const focus=board.contains(document.activeElement)?document.activeElement.dataset.square:null;
    const tabStop=focus||selected||(black?"e7":"e2");
    from=selected;
    window.academyDrag?.(board,draft?null:game,()=>from);
    promote.replaceChildren();hideFen();
    setup.hidden=!draft;tools.hidden=!!draft;
    const state=draft?"Set up board":turnLabel(game);
    turn.textContent=state+(!draft&&game.inCheck()&&state!=="Checkmate"?" · Check":"");
    undo.disabled=!history.length;forward.disabled=!redo.length;
    note.textContent=draft?"Pick a piece and tap a square. Castling rights reset on save.":
      from?"Choose a highlighted square.":last?"Last move · "+last.san:
      creating?"Make moves or set up a position.":"Play out a line. Your moves stay on this device.";
    const choices=from?game.moves({square:from,verbose:true}):[];
    const cells=draft||squares(game);
    const frag=document.createDocumentFragment();
    for(let j=0;j<64;j++){
      const i=black?63-j:j,sq=square(i),piece=cells[i];
      const token=piece?icons[tokens.indexOf(piece)]:"";
      const cell=button(frag,token,()=>tap(i,choices),"sq "+(piece===piece.toUpperCase()?"white":"black")+((Math.floor(i/8)+i)%2?" dark":" light"));
      cell.dataset.square=sq;
      cell.tabIndex=sq===tabStop?0:-1;
      const legal=choices.some(m=>m.to===sq);
      cell.classList.toggle("legal",legal);
      cell.classList.toggle("selected",sq===from);
      cell.classList.toggle("last",!draft&&(sq===last?.to||sq===last?.from));
      cell.setAttribute("aria-label",sq+" "+pieceName(piece)+(legal?", legal move":""));
      node(cell,"span",sq,"coord");
    }
    board.replaceChildren(frag);
    if(focus)board.querySelector('[data-square="'+focus+'"]')?.focus({preventScroll:true});
  }
  function edit(){
    draft=squares(game);
    setup.replaceChildren();
    const palette=node(setup,"div","","posPalette113");
    const selectBrush=piece=>{
      brush=piece;
      for(const b of palette.children)b.setAttribute("aria-pressed",String(b.dataset.piece===brush));
    };
    for(const token of tokens+" "){
      const value=token.trim();
      const b=button(palette,value?"":"Erase",()=>selectBrush(value));
      b.dataset.piece=value;
      b.setAttribute("aria-label",value?pieceName(value):"Erase");
      artwork(b,value);
    }
    selectBrush("K");
    const opts=row(setup);
    const active=node(node(opts,"label","","posSide113"),"select");
    active.setAttribute("aria-label","Side to move");
    active.add(new Option("White to move","w"));
    active.add(new Option("Black to move","b"));
    active.value=game.turn();
    button(opts,"Clear board",()=>{draft.fill("");draw();});
    const actions=row(setup);
    button(actions,"Cancel",()=>{draft=null;draw();});
    button(actions,"Use position",()=>{
      const ranks=[];
      for(let i=0;i<64;i+=8)ranks.push(draft.slice(i,i+8).map(v=>v||".").join("").replace(/\.+/g,m=>String(m.length)));
      try{load(ranks.join("/")+" "+active.value+" - - 0 1");}
      catch(e){note.textContent=e.message;}
    },"posSend113");
    draw();
  }
  draw();
  return new Promise(resolve=>{
    dialog.onclose=()=>{
      busy=false;board.replaceChildren();dialog.replaceChildren(board);dialog.onclose=null;
      resolve(result);
    };
    dialog.showModal();dialog.scrollTop=0;
  });
}
