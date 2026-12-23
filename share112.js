import { Chess } from "./assets/chess.mjs";
import { puzzles } from "./library-data.js?v=76";
import { rpc } from "./gallery.js?v=123";

// Share references only. Never accept a game history, FEN or a solution from chat.
const loadGames=(op,payload={})=>rpc("academy_chat112",{op,payload});
const pieceTypes="kqrbnp", pieceNames=["king","queen","rook","bishop","knight","pawn"];
const pieceName=t=>pieceNames[pieceTypes.indexOf(t)];
const motif=t=>t.replace(/([A-Z0-9])/g," $1").toLowerCase().replace(/^./,c=>c.toUpperCase());
const side=g=>g.turn()==="b"?"Black to move":"White to move";
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const play=(g,u)=>g.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
function add(root,tag,text="",cls=""){
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=text;
  root?.append(node);
  return node;
}
function button(root,text,action,cls=""){
  const b=add(root,"button",text,cls);
  b.type="button";
  b.onclick=action;
  return b;
}
function select(root,label){
  const menu=add(root,"select");
  menu.setAttribute("aria-label",label);
  return menu;
}
function row(root){return add(root,"div","","sRow112");}
function status(root,text){
  const p=add(root,"p",text);
  p.setAttribute("role","status");
  return p;
}

// Reuse the original grid so the Academy's appearance observer continues
// applying the member's current piece set, board colors and coordinates.
const dialog=(globalThis.academyViews ?? document).getElementById("share112")||add(document.body,"dialog");
dialog.id="share112";
dialog.setAttribute("aria-labelledby","shareTitle112");
const board=(globalThis.academyViews ?? document).getElementById("shareBoard112")||add(dialog,"div","","board");
board.id="shareBoard112";
board.setAttribute("role","group");
board.setAttribute("aria-label","Chess position");
function draw(game,black,last,tap,from=""){
  const target=board.contains(document.activeElement)?document.activeElement.dataset.square:"";
  const choices=from?game.moves({square:from,verbose:true}):[];
  const frag=document.createDocumentFragment();
  for(let i=0;i<64;i++){
    const j=black?63-i:i, file=j%8, rank=8-Math.floor(j/8);
    const square="abcdefgh"[file]+rank, p=game.get(square);
    const color=p?.color==="w"?"white":"black";
    const glyph=p?(p.color==="w"?"♔♕♖♗♘♙":"♚♛♜♝♞♟")[pieceTypes.indexOf(p.type)]:"";
    const cell=add(frag,tap?"button":"div",glyph,"sq "+color+((file+rank)%2?" dark":" light"));
    cell.dataset.square=square;
    if(tap){
      cell.type="button";
      cell.onclick=()=>tap(square,choices);
    }
    if(square===last?.from||square===last?.to)cell.classList.add("last");
    if(square===from)cell.classList.add("selected");
    const legal=choices.some(m=>m.to===square);
    if(legal)cell.classList.add("legal");
    cell.setAttribute("aria-label",square+(p?" "+color+" "+pieceName(p.type):" empty")+(legal?", legal move":""));
    add(cell,"span",square,"coord");
  }
  board.replaceChildren(frag);
  if(tap&&target)board.querySelector('[data-square="'+target+'"]')?.focus({preventScroll:true});
}

function puzzlePicker(root,bank,send){
  const filters=row(root);
  const theme=select(filters,"Tactic"), rating=select(filters,"Puzzle rating");
  theme.add(new Option("All tactics",""));
  for(const t of [...new Set(bank.map(p=>p[4]))].sort())theme.add(new Option(motif(t),t));
  for(const [i,name] of ["All ratings","Under 1000","1000–1599","1600+"].entries())rating.add(new Option(name,i));
  const info=status(root,"");
  root.append(board);
  const nav=row(root);
  let matching=[], index=0;
  const prev=button(nav,"Previous",()=>show(index-1));
  const shuffle=button(nav,"Shuffle",()=>show(index+1+Math.floor(Math.random()*(matching.length-1))));
  const next=button(nav,"Next",()=>show(index+1));
  const share=button(root,"Share puzzle",()=>send(String(matching[index])),"sSend112");
  function show(i){
    const n=matching.length;
    board.hidden=share.disabled=!n;
    prev.disabled=next.disabled=shuffle.disabled=n<2;
    if(!n){info.textContent="No matches. Try another tactic or rating.";return;}
    index=(i+n)%n;
    const [,fen,,value,t]=bank[matching[index]], game=new Chess(fen);
    info.textContent=motif(t)+" · "+value+" · "+side(game)+" · #"+(matching[index]+1);
    draw(game,game.turn()==="b");
  }
  function filter(){
    matching=[];
    bank.forEach(([,,,value,t],id)=>{
      if(theme.value&&t!==theme.value)return;
      if(+rating.value&&+rating.value!==(value<1000?1:value<1600?2:3))return;
      matching.push(id);
    });
    show(0);
  }
  theme.onchange=rating.onchange=filter;
  filter();
}

function solve(root,entry,number){
  const [,fen,line,value]=entry;
  const game=new Chess(fen), black=game.turn()==="b";
  const intro=row(root);
  add(intro,"strong",side(game));
  add(intro,"small","Practice · "+value+" · #"+number);
  root.append(board);
  const prompt=status(root,"Select a piece, then its destination.");
  const promotion=row(root);
  let ply=0, from="", last=null;
  function move(m){
    promotion.replaceChildren();
    from="";
    const uci=m.from+m.to+(m.promotion||"");
    if(uci!==line[ply]&&!(ply===line.length-1&&m.san.endsWith("#"))){
      prompt.textContent="Try a different move.";
      draw(game,black,last,tap);
      return;
    }
    last=play(game,uci);
    ply++;
    if(ply===line.length){
      draw(game,black,last);
      prompt.textContent="Solved! "+last.san+" · "+motif(entry[4]);
      return;
    }
    last=play(game,line[ply++]);
    prompt.textContent="Good move. Your opponent played "+last.san+". Your turn.";
    draw(game,black,last,tap);
  }
  function tap(square,choices){
    promotion.replaceChildren();
    const targets=choices.filter(m=>m.to===square);
    if(targets.length===1)return move(targets[0]);
    if(targets.length){
      prompt.textContent="Choose your promotion.";
      for(const m of targets)button(promotion,pieceName(m.promotion),()=>move(m));
      return;
    }
    from=square!==from&&game.get(square)?.color===game.turn()?square:"";
    prompt.textContent=from?"Select a highlighted destination.":"Select a piece, then its destination.";
    draw(game,black,last,tap,from);
  }
  draw(game,black,last,tap);
  button(root,"Restart puzzle",()=>{root.replaceChildren();solve(root,entry,number);});
}

const gameTitle=g=>g.white+" vs "+g.black+" · "+g.result;
function replay(root,g,preview){
  const game=new Chess(), moves=g.moves;
  let ply=0, black=false;
  const history=[];
  const info=row(root);
  const label=add(info,"strong");
  label.setAttribute("role","status");
  button(info,"Flip board",()=>{black=!black;seek(ply);});
  root.append(board);
  const progress=add(root,"input");
  progress.type="range";
  progress.min=0;
  progress.max=moves.length;
  progress.setAttribute("aria-label","Replay position");
  progress.oninput=()=>seek(+progress.value);
  const controls=row(root);
  const start=button(controls,"First",()=>seek(0));
  start.setAttribute("aria-label","Starting position");
  const back=button(controls,"Previous",()=>seek(ply-1));
  const next=button(controls,"Next",()=>seek(ply+1));
  const end=button(controls,"Last",()=>seek(moves.length));
  end.setAttribute("aria-label","Final position");
  function seek(position){
    while(ply<position){
      history[ply]=play(game,moves[ply]);
      ply++;
    }
    while(ply>position){game.undo();ply--;}
    const last=history[ply-1];
    start.disabled=back.disabled=!ply;
    next.disabled=end.disabled=ply===moves.length;
    progress.value=ply;
    label.textContent=(last?Math.ceil(ply/2)+(ply%2?". ":"… ")+last.san:"Start")+" · "+ply+"/"+moves.length;
    progress.setAttribute("aria-valuetext",label.textContent);
    draw(game,black,last);
  }
  seek(preview?moves.length:0);
}
function gamesPicker(root,games,send){
  if(!games.length){
    status(root,"Finish a public matchmaking game to share a replay. Friend games stay private.");
    return;
  }
  const menu=select(root,"Your completed public games");
  for(const game of games){
    const date=new Date(game.stamp);
    const when=Number.isFinite(date.getTime())?" · "+date.toLocaleDateString():"";
    menu.add(new Option(gameTitle(game)+when,game.id));
  }
  const preview=add(root,"div","","sPreview112");
  const share=button(root,"Share game",()=>send(menu.value),"sSend112");
  menu.onchange=()=>{
    preview.replaceChildren();
    share.disabled=true;
    try{
      replay(preview,games[menu.selectedIndex],true);
      share.disabled=false;
    }catch{preview.replaceChildren();status(preview,"This replay is unavailable.");}
  };
  menu.onchange();
}

let busy=false;
function open(kind,ref){
  if(busy||window.inMatch||!["game","puzzle"].includes(kind))return Promise.resolve(null);
  busy=true;
  const picking=ref===undefined, puzzle=kind==="puzzle";
  dialog.replaceChildren();
  const top=row(dialog);
  const title=picking?"Share a "+kind:puzzle?"Shared puzzle":"Game replay";
  add(top,"h2",title).id="shareTitle112";
  const close=button(top,"×",()=>dialog.close(),"sClose112");
  close.setAttribute("aria-label","Close "+title.toLowerCase());
  const root=add(dialog,"div","","sContent112");
  board.hidden=false;
  let result=null, attempt=0;
  function send(value){
    result={kind,ref:value};
    dialog.close();
  }
  async function load(){
    const ticket=++attempt;
    root.replaceChildren();
    status(root,puzzle?"Loading practice puzzles…":"Loading game history…");
    try{
      const data=await (puzzle?puzzles():picking?loadGames("games"):loadGames("game",{ref}));
      if(ticket!==attempt||!dialog.open)return;
      root.replaceChildren();
      if(puzzle){
        if(picking)puzzlePicker(root,data,send);
        else if(data[+ref])solve(root,data[+ref],Number(ref)+1);
        else status(root,"This puzzle is no longer available.");
      }else if(picking)gamesPicker(root,data.items,send);
      else if(data?.id===ref&&data.moves?.length){
        add(root,"strong",gameTitle(data),"sHeading112");
        replay(root,data,false);
      }else status(root,"This game is no longer available.");
    }catch{
      if(ticket!==attempt||!dialog.open)return;
      root.replaceChildren();
      status(root,"Couldn’t open this "+kind+". Check your connection and try again.");
      button(root,"Retry",load);
    }
  }
  return new Promise(resolve=>{
    dialog.onclose=()=>{
      attempt++;
      busy=false;
      board.replaceChildren();
      dialog.replaceChildren(board);
      dialog.onclose=null;
      resolve(result);
    };
    dialog.showModal();
    dialog.scrollTop=0;
    load();
  });
}
for(const event of ["liveStart","identityChanged"])window.addEventListener(event,()=>dialog.close());
export function pickShare112(type){return open(type);}
export function shareCard112({kind,ref}){
  const puzzle=kind==="puzzle";
  const valid=typeof ref==="string"&&(puzzle?/^(0|[1-9]\d{0,3})$/.test(ref):kind==="game"&&uuid.test(ref));
  const card=button(null,"",()=>open(kind,ref),"shareCard112");
  card.disabled=!valid;
  const symbol=add(card,"span",puzzle?"♞":"♜","sIcon112");
  symbol.setAttribute("aria-hidden","true");
  const caption=add(card,"span");
  add(caption,"strong",valid?puzzle?"Solve puzzle":"Replay game":"Unavailable");
  add(caption,"small",puzzle?"Practice · #"+(Number(ref)+1):"Public match");
  return card;
}
