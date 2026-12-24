import {Chess} from "./assets/chess.mjs";
const names={p:"pawn",n:"knight",k:"king",q:"queen",r:"rook",b:"bishop"};
function add(p,tag,text,cls){
 const e=document.createElement(tag);
 if(text!=null)e.textContent=text;
 if(cls)e.className=cls;
 p.append(e);return e;
}
export function mountLeague(root,{rpc,current}){
 root.replaceChildren();
 const box=add(root,"details",null,"league265");
 add(box,"summary","Weekly Five · Practice and standings");
 const body=add(box,"div");
 let tick=0,busy=false,disposed=false;
 const valid=()=>!disposed&&root.isConnected&&box.open&&current()&&!window.inMatch;
 function button(p,label,fn){
  const b=add(p,"button",label);
  b.type="button";b.onclick=()=>{if(valid()&&!busy)fn()};return b;
 }
 async function send(op,args={}){
  if(!valid()||busy)return;
  const id=++tick;busy=true;body.replaceChildren();
  const note=add(body,"p",op==="play"?"Checking your move…":"Opening your week…");
  note.setAttribute("role","status");
  try{
   const state=await rpc(op,args);
   if(!valid()||id!==tick)return;
   busy=false;
   render(state);
  }catch{
   if(!valid()||id!==tick)return;
   body.replaceChildren();
   add(body,"p","Couldn’t confirm the latest result. Refresh to recover your saved place.").setAttribute("role","alert");
   button(body,"Refresh",()=>send("read"));
  }finally{if(id===tick)busy=false}
 }
 function render(s){
  body.replaceChildren();
  if(s.live){add(body,"p","Finish your current game to practice.");return}
  add(body,"small","Week of "+s.week+" · Resets Monday at 00:00 UTC");
  if(typeof s.correct==="boolean"){
   const notice=add(body,"p",s.correct?"Correct. One point earned.":"That move missed the objective. Your attempt was saved.");
   notice.setAttribute("role","status");notice.tabIndex=-1;notice.focus();
  }
  const join=share=>send("join",{week:s.week,share});
  if(!s.joined){
   add(body,"p","Everyone gets the same five positions. One submitted move per board, one point per correct answer. No Elo changes.");
   button(body,"Play privately",()=>join(false));
  }else{
   add(body,"strong",s.score+" / 5 points · "+s.attempts+" attempted");
  }
  if(s.sharing){
   add(body,"p","Weekly alias · "+s.alias+". Withdrawing hides your result and preserves your attempts.");
   button(body,"Withdraw from standings",()=>send("withdraw",{week:s.week}));
  }else if(!s.joined||s.attempts===0){
   add(body,"p",s.eligible?"Join before your first move. Only verified adults who finish can compare results. Your weekly alias and score appear after ten opt-in players finish. Once you play, withdrawing is final.":"Your result stays private. To enter, request adult eligibility under Study emails and opt in before your first move. No subscription is required.");
   if(s.eligible)button(body,"Join weekly standings",()=>join(true));
  }else add(body,"small","Private result · Only you can see it.");
  if(!s.joined)return;
  if(s.attempts<5){
   board(body,s,(move)=>send("play",{week:s.week,step:s.attempts+1,move}),button);
   return;
  }
  if(!s.sharing)return;
  if(!s.leaders?.length)add(body,"p","Standings stay private until ten verified participants finish.");
  else{
   add(body,"h4","Your rank · "+s.rank);
   const table=add(body,"table");
   add(table,"caption","Top 30 and your place · Equal scores share a rank");
   const tr=add(add(table,"thead"),"tr");
   for(const title of ["Rank","Weekly alias","Points"])add(tr,"th",title).scope="col";
   const tb=add(table,"tbody");
   for(const x of s.leaders){
    const row=add(tb,"tr");
    add(row,"td",x.rank);add(row,"td",x.alias+(x.alias===s.alias?" · You":""));add(row,"td",x.score);
   }
  }
  button(body,"Refresh standings",()=>send("read"));
 }
 function clear(){tick++;busy=false;body.replaceChildren();box.open=false}
 box.ontoggle=()=>box.open?send("read"):clear();
 return ()=>{disposed=true;box.ontoggle=null;clear();box.remove()};
}
function board(parent,s,submit,button){
 const g=new Chess(s.fen),white=g.turn()==="w";
 const section=add(parent,"div",null,"round265");
 const grid=add(section,"div",null,"board265");
 grid.setAttribute("role","group");
 grid.setAttribute("aria-label",(white?"White":"Black")+" to move. Choose a piece and destination.");
 const info=add(section,"div");
 add(info,"strong","Board "+(s.attempts+1)+" · "+(white?"White":"Black")+" to move");
 add(info,"p",s.prompt);
 const status=add(info,"p","Select a piece, then its destination.");
 status.setAttribute("role","status");
 let from="",chosen=null;
 const confirm=button(info,"Submit move",()=>{if(chosen)submit(chosen.lan)});
 confirm.disabled=true;
 const cells=[];
 function choose(sq){
  const piece=g.get(sq);chosen=null;
  if(piece?.color===g.turn())from=from===sq?"":sq;
  else if(from)chosen=g.moves({square:from,verbose:true}).find(m=>m.to===sq&&!m.promotion);
  status.textContent=chosen?"Selected "+chosen.san+". Submit when ready.":from?"Choose a legal destination for "+from+".":"Select one of your pieces.";
  confirm.disabled=!chosen;
  for(const b of cells)b.setAttribute("aria-pressed",String(b.dataset.sq===from||b.dataset.sq===chosen?.to));
 }
 for(let i=0;i<64;i++){
  const j=white?i:63-i,rank=8-Math.floor(j/8),file="abcdefgh"[j%8],sq=file+rank;
  const p=g.get(sq),b=button(grid,"",()=>choose(sq));
  b.dataset.sq=sq;b.dataset.shade=String((j%8+rank)%2);
  b.setAttribute("aria-pressed","false");
  b.setAttribute("aria-label",sq+(p?" "+(p.color==="w"?"White ":"Black ")+names[p.type]:" empty"));
  b.tabIndex=i===0?0:-1;
  b.onfocus=()=>{for(const c of cells)c.tabIndex=c===b?0:-1};
  b.onkeydown=e=>{
   const offset={ArrowRight:i%8<7?1:0,ArrowLeft:i%8?-1:0,ArrowUp:-8,ArrowDown:8}[e.key];
   if(offset!=null){e.preventDefault();cells[i+offset]?.focus()}
   if(e.key==="Escape"){from="";choose("")}
  };
  if(p)b.append(window.academyPiece("kqrbnp".indexOf(p.type)+(p.color==="w"?0:6)));
  if(i%8===0)add(b,"span",rank,"rank265");
  if(i>=56)add(b,"span",file,"file265");
  cells.push(b);
 }
}
