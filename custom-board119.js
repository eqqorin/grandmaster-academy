import { Chess } from "./assets/chess.mjs";
import { liveInput } from "./live-input.js?v=117";

// appearance.js observes this board at startup. Reuse the same node and
// pointer listeners when the dialog switches between invitations and games.
const board=(globalThis.academyViews ?? document).getElementById("customBoard119");
let current;
const abortDrag=liveInput(board,{
  press:s=>current?.press(s),
  release:(pickup,s)=>current?.release(pickup,s),
  cancel:()=>current?.clear()
});
const glyphs={w:"♔♕♖♗♘♙",b:"♚♛♜♝♞♟"};
const names={p:"Pawn",n:"Knight",b:"Bishop",r:"Rook",q:"Queen",k:"King"};
const color=side=>side==="w"?"White":"Black";
const other=side=>side==="w"?"b":"w";
function add(root,tag,cls="",text=""){
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=text;
  root.append(node);
  return node;
}
function button(root,text,task,cls=""){
  const node=add(root,"button",cls,text);
  node.type="button";
  node.onclick=task;
  return node;
}
function stamp(ms){
  const n=Math.max(0,Math.ceil(ms/1000));
  return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
}

export function render119(root,game,api){
  current?.destroy();
  const start=game.fen;
  const position=new Chess(start);
  const line=[];
  let view=position, ply=0, state, drawnAt, timer, lastFlag=-Infinity;
  let from="",moves=[],preview=null,busy=false,dead=false;
  const active=()=>state.status==="active" && !state.result;
  const remaining=side=>(side==="w"?state.whiteMs:state.blackMs)-
    (active() && position.turn()===side?performance.now()-drawnAt:0);
  const canMove=()=>!dead && !busy && active() && position.turn()===state.side
    && (!state.seconds || remaining(state.side)>0);
  const shell=add(root,"div","match119");
  const info=add(shell,"div","state119");
  add(info,"small","","Private · Unrated"+(game.seconds?" · "+game.seconds/60+" min":""));
  const heading=add(info,"strong");
  heading.id="customStatus119";
  heading.setAttribute("role","status");
  const detail=add(info,"span");
  const field=add(shell,"div","field119");
  const seats={};
  function player(side){
    const row=add(field,"div","seat119");
    row.dataset.side=side;
    const label=add(row,"b","",side===game.side?"You":game.opponent);
    label.title=label.textContent;
    add(row,"span","",color(side));
    const clock=add(row,"span","clock119");
    clock.id="customClock119"+side;
    clock.setAttribute("role","timer");
    clock.setAttribute("aria-label",color(side)+" time");
    seats[side]={row,clock};
  }
  player(other(game.side));
  const surface=add(field,"div","surface119");
  surface.append(board);
  board.replaceChildren();
  board.hidden=false;
  board.setAttribute("role","group");
  board.setAttribute("aria-label","Custom chessboard, "+color(game.side)+" at the bottom");
  const promo=add(surface,"div","promote119");
  promo.hidden=true;
  player(game.side);
  // The diagram alone cannot tell an invitee which special moves are available.
  const setup=add(shell,"div","start119");
  const [, , rights,ep]=start.split(" ");
  function describe(k,q){
    if(rights.includes(k))return rights.includes(q)?"Both sides":"Kingside";
    return rights.includes(q)?"Queenside":"None";
  }
  const white=describe("K","Q"),black=describe("k","q");
  add(setup,"strong","","Castling rights");
  if(white===black)add(setup,"span","",white==="None"?"None":white==="Both sides"?"Kingside and queenside":white+" for both players");
  else{
    add(setup,"span","","White · "+white);
    add(setup,"span","","Black · "+black);
  }
  if(ep!=="-")add(setup,"span","","En passant · "+ep);
  const notes=add(shell,"div","notation119");
  const index=add(notes,"small");
  const list=add(notes,"div","scores119");
  list.id="customMoves119";
  list.setAttribute("aria-label","Moves");
  const nav=add(notes,"div","replay119");
  const first=button(nav,"First",()=>review(0));
  const previous=button(nav,"Previous",()=>review(ply-1));
  const next=button(nav,"Next",()=>review(ply+1));
  const last=button(nav,"Last",()=>review(line.length));
  const actions=add(shell,"div","matchOptions119");
  const links=add(shell,"div","links119");
  button(links,"Back to matches",()=>api.back());
  const refresh=button(links,"Refresh",()=>api.refresh());

  function tick(){
    if(dead||document.hidden)return;
    for(const side of ["w","b"]){
      const {row,clock}=seats[side];
      const running=active() && position.turn()===side;
      const ms=remaining(side);
      const text=state.seconds?stamp(ms):"Untimed";
      if(clock.textContent!==text)clock.textContent=text;
      row.classList.toggle("turn119",running);
      clock.classList.toggle("low119",!!state.seconds && running && ms<=10000);
      // Only a fresh server snapshot may end a game on time.
      if(state.seconds && running && ms<=0 && !busy && performance.now()-lastFlag>3000){
        lastFlag=performance.now();
        api.refresh();
      }
    }
  }
  function status(){
    let title="",note="";
    const turn=color(position.turn());
    const checked=position.isCheck()?" · Check":"";
    if(state.status==="pending"){
      title=state.host?"Invitation sent":"Your invitation";
      note=turn+" moves first"+checked+". "+(state.seconds?"Clocks start on acceptance.":"No time limit.");
    }else if(active()){
      title=busy?"Sending…":(state.side===position.turn()?"Your turn":"Opponent’s turn")+checked;
      note=preview?"Confirming your move…":turn+" to move"+(state.seconds?" · Clock runs if you leave":"");
    }else if(state.status==="finished"){
      const won=state.result===(state.side==="w"?"1-0":"0-1");
      title=state.result==="1/2-1/2"?"Draw":won?"Victory":"Defeat";
      note=[state.reason,state.result].filter(Boolean).join(" · ");
    }else title=state.status==="declined"?"Invitation declined":"Invitation cancelled";
    heading.textContent=title;
    detail.textContent=note;
  }
  function controls(){
    actions.replaceChildren();
    setup.hidden=state.status!=="pending";
    if(state.status==="pending"){
      if(state.host)button(actions,"Cancel invitation",()=>send("cancel"));
      else{
        button(actions,"Accept",()=>send("accept"),"primary");
        button(actions,"Decline",()=>send("decline"));
      }
    }else if(active()){
      button(actions,"Resign",()=>{
        if(confirm("Resign this private match against "+state.opponent+"?"))send("resign");
      },"resign119");
    }else if(state.status==="finished"){
      button(actions,"Rematch",()=>api.rematch(state),"primary");
    }
    refresh.hidden=!active() && state.status!=="pending";
    lock();
  }
  function lock(){
    for(const b of actions.children)b.disabled=busy;
    refresh.disabled=busy;
    board.setAttribute("aria-busy",String(busy));
    status();
  }
  async function send(op,args={}){
    if(dead || busy)return;
    busy=true;
    clear();
    lock();
    try{await api.act(op,args);}
    finally{
      busy=false;
      if(preview){preview=null;view=position;}
      if(!dead){lock();paint();}
    }
  }
  function clear(){
    if(dead)return;
    from="";
    moves=[];
    promo.hidden=true;
    promo.replaceChildren();
    paint();
  }
  function select(s){
    from=s;
    moves=position.moves({square:s,verbose:true});
    paint();
  }
  function submit(move){
    if(!canMove() || move.before!==position.fen())return clear();
    // Draw the legal move immediately. Only update() advances the actual
    // position, move list and result. A failed request restores the board.
    preview=move;
    view=new Chess(move.after);
    send("move",{move:move.lan});
  }
  function choose(options){
    if(options.length===1)return submit(options[0]);
    promo.hidden=false;
    const panel=add(promo,"div");
    add(panel,"strong","","Promote your pawn");
    for(const type of ["q","r","b","n"]){
      const move=options.find(m=>m.promotion===type);
      if(move)button(panel,names[type],()=>submit(move));
    }
    button(panel,"Cancel",()=>{clear();board.querySelector('[tabindex="0"]')?.focus();});
    panel.querySelector("button").focus({preventScroll:true});
  }
  function press(s){
    if(!canMove() || !promo.hidden)return;
    const own=position.get(s)?.color===state.side;
    const previous=from;
    if(own)select(s);
    return {own,previous,s,version:state.version};
  }
  function release(pickup,s){
    if(!canMove() || pickup.version!==state.version)return clear();
    const options=moves.filter(move=>move.to===s);
    if(options.length)return choose(options);
    if(!pickup.own || pickup.s!==s || pickup.previous===s || board.dataset.dragRelease)clear();
  }
  function tap(s){
    const pickup=press(s);
    if(pickup)release(pickup,s);
  }
  function paint(){
    const check=view.isCheck();
    const recent=preview||line[ply-1];
    const playable=canMove() && promo.hidden;
    board.classList.toggle("play119",playable);
    for(const tile of board.children){
      const s=tile.dataset.square,p=view.get(s),signature=p?p.color+p.type:"-";
      if(tile.dataset.pieceSignature!==signature){
        const label=tile.querySelector(".coord");
        tile.textContent=p?glyphs[p.color]["kqrbnp".indexOf(p.type)]:"";
        tile.append(label);
        tile.dataset.pieceSignature=signature;
        tile.classList.toggle("white",p?.color==="w");
        tile.classList.toggle("black",p?.color==="b");
        tile.setAttribute("aria-label",s+" "+(p?color(p.color)+" "+names[p.type].toLowerCase():"empty"));
      }
      tile.toggleAttribute("data-own",playable && p?.color===state.side);
      tile.classList.toggle("last",recent?.from===s||recent?.to===s);
      tile.classList.toggle("selected",from===s);
      tile.classList.toggle("legal",moves.some(m=>m.to===s));
      tile.classList.toggle("check119",check && p?.color===view.turn() && p.type==="k");
      if(tile.getAttribute("aria-disabled")!==String(!playable))tile.setAttribute("aria-disabled",String(!playable));
      const target=playable && cursor===tile?0:-1;
      if(tile.tabIndex!==target)tile.tabIndex=target;
    }
  }
  let cursor;
  for(let i=0;i<64;i++){
    const n=game.side==="w"?i:63-i;
    const s="abcdefgh"[n%8]+(8-(n>>3));
    const tile=button(board,"",e=>{
      if(!window.PointerEvent || (!e.pointerType && !e.detail && !e.sourceCapabilities?.firesTouchEvents))tap(s);
    },"sq "+(((n>>3)+(n%8))%2?"dark":"light"));
    tile.dataset.square=s;
    add(tile,"span","coord",s);
    if(i===52)cursor=tile;
    tile.onkeydown=e=>{
      const offset=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8})[e.key];
      if(!offset || !canMove())return;
      e.preventDefault();
      if(!board.children[i+offset] || (Math.abs(offset)===1 && ((i+offset)>>3)!==(i>>3)))return;
      cursor.tabIndex=-1;
      cursor=board.children[i+offset];
      cursor.tabIndex=0;
      cursor.focus({preventScroll:true});
    };
  }

  function review(n){
    if(dead || state.status!=="finished" || n<0 || n>line.length)return;
    ply=n;
    view=n?new Chess(line[n-1].after):new Chess(start);
    paint();
    indicate();
  }
  function indicate(){
    const done=state.status==="finished";
    const move=line[ply-1];
    index.textContent=done?(move?"Review · "+move.number+(move.color==="w"?". ":"… ")+move.san:"Starting position"):"Moves";
    first.disabled=previous.disabled=!ply;
    next.disabled=last.disabled=ply===line.length;
    list.querySelector("[aria-current]")?.removeAttribute("aria-current");
    const selected=list.children[ply-1];
    if(selected){
      selected.setAttribute("aria-current","true");
      if(selected.offsetTop<list.scrollTop)list.scrollTop=selected.offsetTop;
      else if(selected.offsetTop+selected.offsetHeight>list.scrollTop+list.clientHeight)
        list.scrollTop=selected.offsetTop+selected.offsetHeight-list.clientHeight;
    }else list.scrollTop=0;
  }
  function notation(){
    const done=state.status==="finished";
    notes.hidden=!line.length;
    nav.hidden=!done;
    if(done)list.replaceChildren();
    for(let i=list.children.length;i<line.length;i++){
      const move=line[i];
      const text=(move.color==="w"?move.number+". ":i?"":move.number+"… ")+move.san;
      if(done)button(list,text,()=>review(i+1));
      else add(list,"span","",text);
    }
    indicate();
  }
  function update(next){
    if(dead || game.id!==next.id || next.fen!==start || next.side!==game.side || next.version<state?.version)return;
    const changed=!state || state.status!==next.status || state.version!==next.version || line.length!==next.moves.length;
    const prior=state;
    drawnAt=performance.now();
    if(!changed){state=next;tick();return;}
    abortDrag();
    from="";moves=[];promo.hidden=true;promo.replaceChildren();
    const before=line.length;
    for(const uci of next.moves.slice(before)){
      const number=position.moveNumber();
      const move=position.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
      line.push({...move,number});
    }
    state=next;
    ply=line.length;
    preview=null;
    view=position;
    if(prior?.status==="active"){
      const move=line.at(-1);
      if(next.status==="finished")window.academySound?.finish(next,next.side);
      else if(line.length>before)window.academySound?.play(position.isCheck()?"check":move.san.startsWith("O-O")?"castle":move.captured?"capture":"move");
    }
    clearInterval(timer);
    if(active()&&state.seconds)timer=setInterval(tick,200);
    tick();controls();paint();notation();
  }
  function destroy(){
    if(dead)return;
    dead=true;
    clearInterval(timer);
    abortDrag();
    current=null;
    board.hidden=true;
    board.replaceChildren();
    board.remove();
    shell.remove();
  }
  current={press,release,clear,destroy};
  update(game);
  return {update,destroy};
}
