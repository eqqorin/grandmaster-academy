import {Chess} from "./assets/chess.mjs";

const minGames=2, minMoves=8, limit=24;
const home=new Chess().fen(), position=fen=>fen.split(" ").slice(0,4).join(" ");
const cost={p:1,n:3,b:3,r:5,q:9,k:0};
const center=s=>["e4","e5","d4","d5"].includes(s);
const castle=m=>m.san.startsWith("O-O");
const checks=m=>/[+#]$/.test(m.san);
const add=(map,key)=>map.set(key,(map.get(key)||0)+1);
const phase=m=>Number(m.before.split(" ")[5])<=10?0:1;
function stats(){
  return {n:0,pieces:new Map(),routes:new Map(),captures:0,checks:0,center:0,castles:0};
}
function count(s,m){
  s.n++;
  add(s.pieces,m.piece);
  add(s.routes,m.lan);
  if(m.captured)s.captures++;
  if(checks(m))s.checks++;
  if(center(m.to))s.center++;
  if(castle(m))s.castles++;
}

// memory85 includes both players. Validate an entire line before learning
// from the selected side only. Include castling and en passant in position keys.
function* learn(rows){
  const seen=new Set(),sources=new Set();
  const model={games:0,all:stats(),stages:[stats(),stats()],book:new Map(),
    w:{games:0,first:new Map()},b:{games:0,first:new Map()},ready:false};
  for(const row of Array.isArray(rows)?rows.slice(0,80):[]){
    if(model.games>=limit)break;
    if(!["w","b"].includes(row?.side)||typeof row.moves!=="string"||row.moves.length>3600||
      typeof row.start!=="string"||row.start.length>105||sources.has(row.source))continue;
    const moves=row.moves.trim().split(/\s+/);
    if(moves.length>600 || moves.some(m=>!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)))continue;
    const key=position(row.start)+"|"+moves.join(" ");
    if(seen.has(key))continue;
    const sample=[];
    try {
      const game=new Chess(row.start);
      for(let i=0;i<moves.length;i++){
        const uci=moves[i], m=game.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
        if(m.lan!==uci)throw Error("Invalid recorded move");
        if(m.color===row.side)sample.push(m);
        if(i%10===9)yield;
      }
    } catch {continue}
    if(!sample.length)continue;
    seen.add(key);
    if(row.source)sources.add(row.source);
    model.games++;
    const side=model[row.side];
    side.games++;
    if(position(row.start)===position(home))add(side.first,sample[0].san);
    for(const m of sample){
      const id=position(m.before);
      if(!model.book.has(id))model.book.set(id,new Map());
      add(model.book.get(id),m.lan);
      count(model.all,m);
      count(model.stages[phase(m)],m);
    }
    yield;
  }
  model.ready=model.games>=minGames&&model.all.n>=minMoves;
  return model;
}
export function trainGhost(rows){
  const build=learn(rows);
  let result;
  do result=build.next();while(!result.done);
  return result.value;
}

function weighted(choices,random){
  const sum=choices.reduce((n,c)=>n+c.weight,0);
  let ticket=random()*sum;
  return choices.find(c=>(ticket-=c.weight)<0)||choices.at(-1);
}
function estimate(m,memory){
  // Favor learned piece choices and destinations in the same game phase.
  // A lightweight exchange check discourages giving material away on a
  // novel board. Never modify the Arena position to evaluate candidates.
  const stage=memory.stages[phase(m)],s=stage.n>=6?stage:memory.all;
  const visits=s.routes.get(m.lan)||0;
  let weight=1+(s.pieces.get(m.piece)||0)*7/s.n;
  weight*=1+Math.min(visits,5)*2;
  if(center(m.to))weight*=1+6*s.center/s.n;
  if(checks(m))weight*=1+10*s.checks/s.n;
  if(castle(m))weight*=2+6*memory.all.castles/memory.games;
  if(m.captured)weight*=1+6*s.captures/s.n;
  const after=new Chess(m.after);
  const threat=after.isAttacked(m.to,after.turn())?cost[m.promotion||m.piece]:0;
  const gain=(cost[m.captured]||0)+(m.promotion?cost[m.promotion]-1:0);
  if(threat>gain)weight*=after.isAttacked(m.to,m.color)?0.6:0.035;
  if(gain>threat)weight*=1+2*(gain-threat);
  return {move:m,weight};
}
export function chooseGhost(game,model,random=Math.random){
  if(!model?.ready||!game||game.isGameOver())return null;
  const moves=game.moves({verbose:true});
  if(!moves.length)return null;
  const known=model.book.get(position(game.fen()));
  if(known){
    const matches=moves.filter(m=>known.has(m.lan)).map(move=>({move,weight:known.get(move.lan)}));
    if(matches.length){
      const {move,weight}=weighted(matches,random);
      return {move,exact:true,count:weight,total:matches.reduce((sum,m)=>sum+m.weight,0)};
    }
  }
  const mate=moves.find(m=>m.san.endsWith("#"));
  return {move:mate||weighted(moves.map(m=>estimate(m,model)),random).move,exact:false};
}

function mount({el,add:node,get}){
  const mode=el("amode"),option=new Option("Ghost Opponent","ghost99");
  option.disabled=true;
  mode.add(option);
  const panel=document.createElement("article");
  panel.id="ghost99";panel.className="panel";
  el("dna97").after(panel);
  const note=document.createElement("p");
  note.id="ghostHint99";note.hidden=true;
  note.setAttribute("role","status");
  el("astatus").after(note);
  let model,last,run=0,dirty=true,building=false;
  const button=(parent,label,onclick)=>{
    const b=node(parent,"button",label);
    b.type="button";b.onclick=onclick;
    return b;
  };
  function render(){
    panel.replaceChildren();
    const head=node(panel,"div","");
    head.className="ghostHead99";
    node(head,"h3","Ghost Opponent");
    node(head,"small","Unrated practice");
    if(!model){node(panel,"p","Reading your reviewed games…");return}
    const {games,all,ready}=model;
    const counts=games+" reviewed "+(games===1?"game":"games")+" · "+all.n+" of your moves";
    node(panel,"strong",counts+(games===limit?" · Latest "+limit+" on this device":""));
    node(panel,"p",ready?
      "Your ghost replays moves you made in familiar positions. On new boards it estimates a reply from your piece choices, checks and captures.":
      "Review at least 2 different games with 8 of your moves in total. Choose your side in each review so the ghost learns your decisions.");
    const controls=node(panel,"div","");
    controls.className="ghostActions99";
    if(!ready){
      const review=button(controls,"Review a game",()=>{if(!window.inMatch)window.page("journal84")});
      review.className="primary";
      button(controls,"Import PGN",()=>{if(!window.inMatch)window.page("importGame")});
      return;
    }
    const facts=document.createElement("div");
    facts.className="ghostStats99";
    controls.before(facts);
    for(const [label,key] of [["Captures","captures"],["Checks","checks"],["Center moves","center"]]){
      const stat=node(facts,"span",label);
      node(stat,"b",Math.round(100*all[key]/all.n)+"%");
      stat.title=all[key]+" of "+all.n+" moves";
    }
    const select=node(controls,"select","");
    select.id="ghostSide99";select.setAttribute("aria-label","Play against your ghost as");
    select.add(new Option("Play as White","w"));
    select.add(new Option("Play as Black","b"));
    select.value=model.w.games>=model.b.games?"b":"w";
    const play=button(controls,"Play my ghost",()=>{
      if(window.inMatch||!model?.ready)return;
      if(mode.disabled){info.textContent="Finish your active Arena challenge first.";return}
      if(!el("arenaMoves").hidden&&!confirm("Replace your current practice game?"))return;
      el("aside").value=select.value;
      el("apos").value="start";
      mode.value="ghost99";
      window.page("arena");
      el("areset").click();
    });
    play.id="ghostPlay99";play.className="primary";
    const info=node(panel,"small","");
    info.setAttribute("role","status");
    select.onchange=()=>{
      const color=select.value==="w"?"Black":"White",side=select.value==="w"?model.b:model.w;
      const first=[...side.first].sort((a,b)=>b[1]-a[1])[0];
      info.textContent="Ghost plays "+color+" · "+(first?
        "Your most frequent first move was "+first[0]+" in "+first[1]+" "+(first[1]===1?"game":"games")+".":
        side.games?"No standard opening recorded for this side.":"No reviews for this side yet. Replies use your overall style.");
    };
    select.onchange();
  }
  function prepare(){
    if(!dirty||building||window.inMatch)return;
    building=true;
    const ticket=++run,steps=learn(get("memory85",[]));
    function batch(){
      if(ticket!==run)return;
      if(window.inMatch){building=false;return}
      const start=performance.now();
      let result;
      do result=steps.next();while(!result.done && performance.now()-start<7);
      if(!result.done){setTimeout(batch,0);return}
      building=false;dirty=false;
      model=result.value;
      option.disabled=!model.ready;
      option.textContent=model.ready?"Ghost Opponent":"Ghost Opponent · See My coach";
      render();
    }
    batch();
  }
  window.ghostChoice99=game=>{
    if(window.inMatch||mode.value!=="ghost99"||!model?.ready)return null;
    last=chooseGhost(game,model);
    return last?.move.lan||null;
  };
  window.ghostDraw99=game=>{
    note.hidden=mode.value!=="ghost99"||!!window.inMatch;
    if(note.hidden){last=null;return}
    if(last?.move.after===game.fen()){
      note.textContent=last.exact?
        last.move.san+" · Replayed from your games. You chose it "+last.count+" of "+last.total+" times here.":
        last.move.san+" · Estimated reply. This position wasn’t in your reviews.";
    }else note.textContent="Ghost Opponent · "+(model?.games||0)+" reviewed games · Unrated";
  };
  window.addEventListener("visit",({detail})=>{if(detail==="coach"||detail==="arena")prepare()});
  window.addEventListener("reviewCardsChanged",()=>{run++;building=false;dirty=true});
  window.addEventListener("identityChanged",()=>{
    run++;building=false;dirty=true;model=last=null;option.disabled=true;note.hidden=true;render();
  });
  render();
  if(!el("arena").classList.contains("hidden")||!el("coach").classList.contains("hidden"))prepare();
}
if(typeof document!=="undefined")mount(await import("./state84.js?v=84"));
