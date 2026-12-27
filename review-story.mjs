import {counts266} from "./comparison266.mjs";
import {Chess} from "./assets/chess.mjs";
import {openings} from "./library-data.js?v=76";
import {lesson253,profile} from "./report239.js";

const color={w:"White",b:"Black"}, names={p:"pawn",n:"knight",b:"bishop",r:"rook",q:"queen",k:"king"};
const mark=r=>r.number+r.san;
const edge=n=>n>=1.5?"White ahead":n>=.5?"White slightly better":n<=-1.5?"Black ahead":n<=-.5?"Black slightly better":"roughly equal";
const swing=r=>r.beforeText+" → "+r.afterText;
const line=r=>r.line.slice(0,12).map((s,i)=>{
 const ply=i+(r.side==="b"?1:0);
 return (ply%2?i===0?r.turn+"... ":"":(+r.turn+ply/2)+". ")+s;
}).join(" ");
function idea(m){
 if(m.san.endsWith("#"))return "delivers checkmate";
 if(m.promotion)return "promotes to a "+names[m.promotion];
 if(m.san.startsWith("O-O"))return "brings the rook toward the center and moves the king off the e-file";
 if(m.captured)return "takes the "+names[m.captured]+" on "+m.to+(m.san.includes("+")?" with check":"");
 if(m.san.includes("+"))return "forces a reply to check";
 if(m.piece==="p"&&/^[de][45]$/.test(m.to))return "claims space in the center";
 if("nb".includes(m.piece)&&m.from[1]===(m.color==="w"?"1":"8"))return "develops the "+names[m.piece]+" to "+m.to;
 return "moves the "+names[m.piece]+" to "+m.to;
}
// Report geometric threats as candidates. A defender may be pinned or have counterplay.
export function motifs(fen,lan){
 const before=new Chess(fen),after=new Chess(fen),m=after.move(lan);
 const pieces=after.board().flat().filter(Boolean),enemy=pieces.filter(p=>p.color!==m.color);
 const targets=enemy.filter(p=>p.type!=="p"&&after.attackers(p.square,m.color).includes(m.to));
 const notes=[];
 if(targets.length>=2)notes.push("Possible fork from "+m.to+" against "+targets.map(p=>p.square).join(" and ")+". Test the strongest defense.");
 if(targets.length===1&&targets[0].type!=="k"){
  const target=targets[0];
  const guards=after.attackers(target.square,target.color).filter(s=>s!==target.square);
  notes.push("From "+m.to+", the "+names[m.promotion||m.piece]+" attacks the "+names[target.type]+" on "+target.square+". "+(guards.length?"Check the defense from "+guards.join(", ")+".":"No other piece guards that square."));
 }
 for(const p of enemy.filter(p=>p.type!=="p")){
  const discovered=after.attackers(p.square,m.color).find(s=>s!==m.to&&before.get(s)?.type===after.get(s)?.type&&!before.attackers(p.square,m.color).includes(s));
  if(discovered)notes.push("Leaving "+m.from+" opens an attack from "+discovered+" on "+p.square+".");
 }
 const king=enemy.find(p=>p.type==="k");
 if(king&&"brq".includes(m.piece)&&!after.inCheck()){
  for(const p of enemy.filter(p=>p.type!=="k"&&after.attackers(p.square,m.color).includes(m.to))){
   const probe=new Chess(after.fen());probe.remove(p.square);
   if(probe.attackers(king.square,m.color).includes(m.to))notes.push("The "+names[p.type]+" on "+p.square+" is pinned to the king on "+king.square+".");
  }
 }
 if("nb".includes(m.piece)&&(m.color==="w"?+m.to[1]>=5:+m.to[1]<=4)&&
    after.attackers(m.to,m.color).some(s=>after.get(s).type==="p")&&
    !enemy.some(p=>p.type==="p"&&Math.abs(p.square.charCodeAt(0)-m.to.charCodeAt(0))===1&&(m.color==="w"?p.square[1]>m.to[1]:p.square[1]<m.to[1])))
  notes.push("Potential outpost on "+m.to+". A friendly pawn supports it and no adjacent enemy pawn can advance to challenge it.");
 return notes;
}
export function explain(r){
 const game=new Chess(r.fen);game.move(r.played);
 const reply=r.refutation?game.move(r.refutation):null;
 const best=new Chess(r.fen).move(r.bestU);
 const why=reply?r.san+" allows "+reply.san+", which "+idea(reply)+". ":"";
 if(reply?.captured&&reply.to===r.played.slice(2,4)&&!game.moves({verbose:true}).some(m=>m.to===reply.to&&m.captured)){
  return [why+"There is no immediate recapture.",best.san+" "+idea(best)+".",...motifs(r.fen,r.bestU).slice(0,2)].join(" ");
 }
 return [why+best.san+" "+idea(best)+".",...motifs(r.fen,r.bestU).slice(0,2)].join(" ");
}
export function moments(rows){
 // Compress already decisive scores so a lost queen in a level game
 // outweighs extra material dropped in an already lost position.
 return rows.map((r,i)=>({r,i,weight:Math.abs(Math.tanh(r.before/4)-Math.tanh(r.after/4))}))
  .filter(({r})=>r.needsReview&&r.played!==r.bestU)
  .sort((a,b)=>b.weight-a.weight||b.r.loss-a.r.loss||a.i-b.i);
}
export function book(rows,entries){
 let name="",length=0,match=0,next=new Set();
 if(rows[0].fen!==new Chess().fen())return {name,length,match,next};
 for(const e of entries){
  const moves=e.pgn.replace(/\d+\.\s*/g,"").trim().split(/\s+/);
  let i=0;
  while(i<moves.length&&moves[i]===rows[i]?.san)i++;
  if(i===moves.length&&i>length){name=e.eco+" · "+e.name;length=i}
  if(i>match){match=i;next.clear()}
  if(i===match&&moves[i])next.add(moves[i]);
 }
 return {name,length,match,next};
}
export function ending(r){
 const men=r.fen.split(" ")[0].toLowerCase().replace(/[^qrbn]/g,"");
 const value=[...men].reduce((n,p)=>n+({q:9,r:5,b:3,n:3})[p],0);
 if(value>14&&!(men==="qq"))return "";
 return men?[...new Set(men)].map(p=>names[p]).join(" and ")+" ending":/p/i.test(r.fen.split(" ")[0])?"king and pawn ending":"bare kings";
}
function clockText(c){return c?.match(/\[%clk\s+(\d+:\d\d:\d\d(?:\.\d+)?)\]/)?.[1]}
export function annotated(rows,headers,comments,depth){
 const game=new Chess(rows[0].fen);
 for(const [k,v] of Object.entries(headers)){
  if(v!=null&&/^[A-Za-z][A-Za-z0-9_]*$/.test(k)&&!["FEN","SetUp"].includes(k))
   game.setHeader(k,String(v).replace(/["\\\r\n]/g,"'"));
 }
 const critical=new Set(moments(rows).map(x=>x.i));
 for(const [i,r] of rows.entries()){
  game.move(r.played);
  const score=r.afterText.replace("−","-").replace("+M","#").replace("-M","#-").replace(/^\+/,"");
  const tag=/^(?:#-?\d+|-?\d+(?:\.\d+)?)$/.test(score)?"[%eval "+score+","+depth+"] ":r.afterText+" ";
  const original=String(comments[game.fen()]||"").replace(/\[%eval[^\]]*\]/g,"").replace(/[{}\r\n]/g," ").trim();
  game.setComment([original,tag+(critical.has(i)?"Turning point. ":"")+r.label+".",r.reason,explain(r),"Stockfish "+line(r)].filter(Boolean).join(" ").replace(/[{}]/g,""));
 }
 return game.pgn();
}
const put=(p,t,s,cls)=>{
 const e=document.createElement(t);if(cls)e.className=cls;
 if(s)e.textContent=s;p.append(e);return e;
};
function button(p,s,fn){
 const b=put(p,"button",s);b.type="button";b.onclick=fn;return b;
}
function fold(p,s){
 const d=put(p,"details");put(d,"summary",s);return d;
}
function technique(r){
 const g=new Chess(r.fen),m=g.move(r.bestU);
 if(m.san.endsWith("#"))return "Finish with "+m.san+". There is no legal reply.";
 if(m.promotion)return "Promote on "+m.to+" with "+m.san+".";
 if(m.captured)return "Calculate the exchange on "+m.to+" first. "+(g.moves({verbose:true}).some(x=>x.to===m.to&&x.captured)?"A recapture is legal. Compare the resulting material.":"There is no immediate recapture.");
 if(m.piece==="k"){
  const pawns=g.board().flat().filter(p=>p?.type==="p");
  const distance=(a,b)=>Math.max(Math.abs(a.charCodeAt(0)-b.charCodeAt(0)),Math.abs(a[1]-b[1]));
  const closer=pawns.filter(p=>distance(m.to,p.square)<distance(m.from,p.square)).sort((a,b)=>distance(m.to,a.square)-distance(m.to,b.square))[0];
  if(closer)return m.san+" brings the king one step closer to the "+color[closer.color]+" pawn on "+closer.square+". Check the opposing king’s route before pushing.";
 }
 if(m.piece==="p")return m.san+" leaves "+Math.abs((m.color==="w"?8:1)-Number(m.to[1]))+" ranks to promotion. Check for a blockade before racing.";
 return m.san+" "+idea(m)+". "+(m.piece==="r"?"Compare this rook placement with checking from the side.":"Trace the opponent’s strongest reply in the line below.");
}
function focusRow(p,r,jump){
 button(p,mark(r)+"  ·  "+swing(r),()=>jump(r));
 put(p,"p",r.label+" · "+explain(r));
 put(p,"small","Best line  "+line(r));
}
function plan(p,rows,side,jump,rating,elo,history,comments,depth,headers,temporary){
 const own=rows.filter(r=>r.side===side);
 if(!own.length)return;
 const {index}=profile(rating,elo),lesson=lesson253(rows,side,index,depth);
 const games=history.slice(0,20), counts=new Map();
 for(const g of games)for(const t of new Set(g.themes||[]))counts.set(t,(counts.get(t)||0)+1);
 const patterns=[...counts].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).slice(0,3);
 const body=fold(p,"Decision habits & seven-day plan · "+color[side]);
 const clocks=own.map(r=>[r,clockText(comments[rows[rows.indexOf(r)+1]?.fen||afterFen(r)])]).filter(x=>x[1]);
 put(body,"p",own.filter(r=>/[+#]/.test(r.san)).length+" checks · "+own.filter(r=>r.san.includes("x")).length+" captures · "+own.length+" decisions.");
 if(clocks.length){
  const low=clocks.filter(([,t])=>t.split(":").reduce((n,x)=>60*n+Number(x),0)<=30);
  put(body,"p",low.length+" of "+clocks.length+" recorded clocks ended at 30 seconds or less. "+low.filter(([r])=>r.needsReview).length+" of those moves were flagged.");
  for(const [r,t] of low.filter(([r])=>r.needsReview).slice(0,3))button(body,mark(r)+" · "+t,()=>jump(r));
 }else put(body,"p","No move clocks recorded. Time pressure is unknown.");
 put(body,"p","Before seeing the line, recall your intention. Did you stop calculating after finding a check or assume a trade was forced?");
 if(games.length)put(body,"p",patterns.length?"My Coach · "+patterns.map(([t,n])=>t+" in "+n+" of "+games.length+" recent reviews").join(" · "):"No repeated theme yet across "+games.length+" recent reviews.");
 put(body,"strong",lesson.skill+" · up to 10 minutes a day");
 const main=rows[lesson.moments[0]?.ply-1]||own[0];
 const end=own.find(ending), mid=own.find(r=>+r.turn>10&&!ending(r));
 const days=[
  [main,"Replay the decision without hints. "+lesson.drill],
  [own.find(r=>r.needsReview&&+r.turn<=10)||own[0],"Name the opening idea and predict the next reply."],
  [main,"Solve five puzzles on "+(lesson.moments[0]?.theme||lesson.skill)+". Write down the opponent’s best defense."],
  [mid||main,"Compare your least active piece with your opponent’s. Calculate two ways to improve yours."],
  [end||own.at(-1),end?"Play both sides from this ending. Compare each attempt with the engine line.":"Replay the final position before your move. Which exchanges would favor you?"],
  [rows[lesson.moments[1]?.ply-1]||main,"Play a rapid game. Before each move, check the opponent’s forcing replies."],
  [main,"Retry without arrows. Score one point each for the move, the reply and the follow-up. Repeat below 3/3."]
 ];
 const bar=put(p,"div",null,"bar"),progress=put(bar,"strong"),done=new Set();
 const why=put(p,"small");why.hidden=temporary;
 const nav=put(p,"div",null,"days288");
 let current=0;
 const buttons=days.map((_,i)=>button(nav,String(i+1),()=>choose(i)));
 const descriptions=[];
 const cards=days.map(([r,task],i)=>{
  const item=put(p,"div",null,"day");
  button(item,"Day "+(i+1)+" · Review "+mark(r),()=>jump(r));descriptions.push(put(item,"span",task));
  return item;
 });
 let binding,closed=false;
 const toggle=button(p,"Mark day complete",()=>{
  if(binding)return binding.toggle(current);
  if(done.has(current))done.delete(current);else done.add(current);
  choose(current);
 });
 const status=put(p,"small",temporary?"Checkmarks are temporary in this demo.":"Loading your saved plan…");
 status.setAttribute("role","status");
 if(!temporary){
  toggle.disabled=true;
  import("./week289.mjs").then(({bindWeek})=>bindWeek({
   rows,side,headers,tasks:days.map(([r,task])=>mark(r)+" · "+task),alive:()=>!closed,
   update(row){
    if(closed||!row)return;
    done.clear();row.done.forEach((v,i)=>{if(v)done.add(i)});
    row.tasks.forEach((t,i)=>{descriptions[i].textContent=t});
    why.textContent=row.reason;
    status.textContent=row.status;choose(current);
   }
  })).then(link=>{
   if(closed){link?.close();return}
   binding=link;toggle.disabled=!binding;
  }).catch(()=>{status.textContent="Could not open your account plan. Reopen this review to retry."});
 }
 function choose(k){
  current=k;progress.textContent="Seven-day plan · "+done.size+" / 7 complete";
  buttons.forEach((b,i)=>{
   b.textContent=done.has(i)?"✓":String(i+1);
   b.setAttribute("aria-label","Day "+(i+1)+(done.has(i)?", complete":""));
   b.setAttribute("aria-pressed",String(k===i));cards[i].hidden=i!==k;
  });
  toggle.textContent=done.has(k)?"Mark incomplete":"Mark day complete";
 }
 choose(0);
 p.append(body);
 return ()=>{closed=true;binding?.close()};
}
function afterFen(r){const g=new Chess(r.fen);g.move(r.played);return g.fen()}

export function mountReview({E,rows,side,headers,comments,depth,rating,history,select,active,filterBy,temporary,walk}){

 const top=document.createElement("section"),body=document.createElement("section");
 top.className="lens";body.className="lens panel";body.id="reviewStory";
 function jump(r){if(active())select(rows.indexOf(r))}
 put(body,"style",`
#gameReview[data-review-tab] .sheet70{min-width:0;overflow-wrap:anywhere}
#gameReview[data-review-tab] #reviewBoard{aspect-ratio:1;grid-template:repeat(8,minmax(0,1fr))/repeat(8,minmax(0,1fr));width:100%;height:100%}
#gameReview[data-review-tab] .frame70{aspect-ratio:1;min-height:0;align-self:start}
#gameReview[data-review-tab] #stage70{position:relative;top:auto;width:min(100%,max(335px,calc(100svh - 270px)))}
#gameReview .tabs288,#gameReview .sides288,#gameReview .days288{display:flex;align-items:stretch;gap:4px;padding:6px;border-bottom:1px solid var(--ui-line)}
#gameReview .tabs288 button,#gameReview .sides288 button,#gameReview .days288 button{flex:1 1 0;min-width:0;min-height:44px;padding:6px 1px;font-size:clamp(12px,1.5vw,14px);border:0;background:transparent;color:inherit}
#gameReview .tabs288 button[aria-pressed=true],#gameReview .sides288 button[aria-pressed=true],#gameReview .days288 button[aria-pressed=true]{color:#241b0e;background:#eac484;border-radius:7px}
#gameReview .overview288,#gameReview .training288,#gameReview #reviewStory{padding:0 15px 12px;margin:0;min-width:0}
#gameReview #reviewStory{padding-top:15px;border:0;background:none}
#gameReview .accuracy288{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}
#gameReview .accuracy288 button{min-width:0;white-space:normal;text-align:left;padding:12px;display:block}
#gameReview .accuracy288 b{display:block;font-size:1.45rem;line-height:1.4}
#gameReview .accuracy288 span{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#gameReview .overview288 .hint288{border-inline-start:3px solid #d5a85f;background:color-mix(in srgb,currentColor 5%,transparent);padding:10px 12px;border-radius:7px;margin:12px 0;font-size:.94rem}
#gameReview .overview288 .wide288{width:100%;background:#eac484;color:#251c10;margin:0 0 9px}
#gameReview .graph288{margin:8px 0 0;background:var(--ui-panel);border:1px solid var(--ui-line);padding:8px 12px;border-radius:12px;position:relative}
#gameReview .graph288 .bar{font-size:13px;justify-content:space-between;font-variant-numeric:tabular-nums}
#gameReview .graph288 .trend{height:56px;color:color-mix(in srgb,#d29847 64%,currentColor);pointer-events:none}
#gameReview .graph288 input{width:calc(100% - 24px);position:absolute;bottom:8px;left:12px;margin:0;height:56px;cursor:pointer;opacity:0}
#gameReview .graph288 input::-webkit-slider-thumb{-webkit-appearance:none;width:2px;height:44px}
#gameReview .graph288 input{appearance:none}
#gameReview .graph288:focus-within{outline:2px solid currentColor}
#gameReview .lens .day[hidden],#gameReview[data-review-tab]:not([data-review-tab=training]) :is(#decisionLab,.training288,#practice94),
#gameReview[data-review-tab]:not([data-review-tab=insights]) :is(#report239,#reviewStory,#book141),
#gameReview[data-review-tab]:not([data-review-tab=moves]) :is(#results94,.sides288,#reviewRows,.bar266,#reviewSummary,.columns70),
#gameReview[data-review-tab]:not([data-review-tab=overview]) .overview288,
#gameReview:is([data-review-tab=training],[data-review-tab=insights]) :is(#analysis70,#consequence85,#line70,#alts84),
#gameReview[data-review-tab=overview] #trainSummary{display:none!important}
#gameReview[data-review-tab] #trainSummary:not([hidden]){grid-template-columns:minmax(0,1fr)}
#gameReview .training288{padding-top:12px}
#gameReview .training288 .day{display:block}
#gameReview .training288 .day span{display:block;margin-top:9px}
#gameReview .training288 .day button{width:100%}
#gameReview .training288 .days288{padding-inline:0}
@media(max-width:800px){
 #gameReview[data-review-tab] .layout70{margin-inline:0}
 #gameReview[data-review-tab] #stage70{width:min(100%,max(274px,calc(100svh - 286px)))}
 #gameReview[data-review-tab] #analysis70{display:block;padding:10px 12px}
 #gameReview .graph288 .trend,#gameReview .graph288 input{height:44px}
 #gameReview .graph288{margin:4px 0;padding:6px 12px}
 #gameReview .tabs288{gap:1px;padding:4px}
 #gameReview .overview288,#gameReview .training288,#gameReview #reviewStory{padding-inline:10px}
}
@media(min-width:801px){
 #gameReview[data-review-tab] .sheet70{max-height:max(540px,calc(100svh - 102px));overflow:auto;scrollbar-width:thin}
 #gameReview .tabs288{position:sticky;top:0;z-index:3;background:var(--ui-panel)}
}

 #gameReview .lens{min-width:0;text-align:left;overflow-wrap:anywhere;line-height:1.5;margin-block:.6rem}
 #gameReview .lens p{margin:.35rem 0 .75rem;max-width:74ch;color:inherit;font-size:1rem}
 #gameReview .lens small{display:block;margin:.25rem 0 .8rem;font-variant-numeric:tabular-nums}
 #gameReview .lens button,#gameReview .lens summary{min-height:44px;white-space:normal;max-width:100%;cursor:pointer}
 #gameReview .lens summary{padding:.75rem .2rem;font-weight:700}
 #gameReview .lens details{border-top:1px solid color-mix(in srgb,currentColor 18%,transparent)}
 #gameReview .lens .bar{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap}
 #gameReview .lens .bar strong{margin-right:auto;font-size:1.18rem}
 #gameReview .lens .day{display:grid;grid-template-columns:minmax(7rem,24%) 1fr;gap:.8rem;align-items:center;margin:.6rem 0}
 #gameReview .lens .trend{width:100%;display:block;height:62px;background:linear-gradient(transparent 49%,#9997 49% 51%,transparent 51%);border-radius:5px}
 #gameReview .lens .quick{display:grid;grid-template-columns:1fr 1fr;gap:6px}
 #gameReview .lens :focus-visible{outline:2px solid currentColor;outline-offset:2px}
 #gameReview .lens .quick details[open]{grid-column:1/-1}\n #gameReview .lens .quick summary{padding:.5rem;font-size:.9rem}\n #gameReview .lens .delta{font-weight:650;font-variant-numeric:tabular-nums;margin-bottom:.4rem}
 #gameReview .lens .delta:empty{display:none}
 #gameReview .lens .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:.65rem}
 #gameReview .lens .tile{padding:.85rem;border-radius:.7rem;background:color-mix(in srgb,currentColor 5%,transparent)}
 `);
 const ranked=moments(rows),first=ranked[0]?.r;
 const delta=put(top,"div","","delta");
 const quick=put(top,"div",null,"quick");
 button(quick,"Game story",()=>{open("insights");body.scrollIntoView({block:"start"});heading.focus({preventScroll:true})});
 const tools=fold(top,"More tools");
 const head=put(body,"div",null,"bar"),heading=put(head,"strong","Game story · "+(headers.Result||"*"));
 heading.tabIndex=-1;
 const download=button(head,"Annotated PGN",()=>{
  if(!active())return;
  const url=URL.createObjectURL(new Blob([annotated(rows,headers,comments,depth)],{type:"application/x-chess-pgn"}));
  const a=document.createElement("a");a.href=url;a.download="Academy-review.pgn";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 });
 download.setAttribute("aria-label","Download annotated PGN");
 const shifts=[];
 for(const r of rows){
  const lead=r.after>=1?"White":r.after<=-1?"Black":"Level";
  if(lead!==shifts.at(-1)?.lead)shifts.push({lead,r});
 }
 const storyline=shifts.length<=4?shifts:[shifts[0],...shifts.slice(-3)];
 put(body,"p",storyline.map(({lead,r},i)=>(i===1&&shifts.length>4?"… ":"")+lead+" after "+mark(r)).join(" → ")+".");
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
 svg.setAttribute("viewBox","0 0 600 62");svg.setAttribute("preserveAspectRatio","none");svg.setAttribute("class","trend");svg.setAttribute("aria-hidden","true");
 const path=document.createElementNS(svg.namespaceURI,"polyline");
 const chartX=i=>rows.length===1?300:1+598*i/(rows.length-1);
 const coords=rows.map((r,i)=>chartX(i)+","+(31-28*Math.tanh(r.after/4)));
 if(rows.length===1)coords.unshift("0,"+(31-28*Math.tanh(rows[0].before/4)));
 path.setAttribute("points",coords.join(" "));
 path.setAttribute("fill","none");path.setAttribute("stroke","currentColor");path.setAttribute("stroke-width","2");path.setAttribute("vector-effect","non-scaling-stroke");svg.append(path);body.append(svg);
 put(body,"small","White above the line · Black below · Stockfish 19 at depth "+depth+" · Large scores compressed");
 if(first&&edge(first.before)!==edge(first.after))put(body,"p",color[first.side]+" played "+mark(first)+". The assessment went from "+edge(first.before)+" to "+edge(first.after)+". "+(first.best===first.san?"":first.best+" was the engine’s choice."));
 put(body,"strong",first?"Biggest swing · "+mark(first):"No flagged turning points at this depth");
 const tiles=put(body,"div",null,"tiles");
 for(const {r} of ranked.slice(0,3))focusRow(put(tiles,"div",null,"tile"),r,jump);
 if(ranked.length>3){
  const rest=fold(body,"Other turning points · "+(ranked.length-3));
  rest.ontoggle=()=>{if(rest.open&&rest.childElementCount===1)for(const {r} of ranked.slice(3))focusRow(rest,r,jump)};
 }
 const gem=rows.find(r=>r.label==="Brilliant")||rows.find(r=>r.label==="Great move");
 if(gem){button(body,gem.label+" · "+mark(gem),()=>jump(gem));put(body,"p",gem.reason)}
 const opening=fold(body,"Opening & theory");
 const label=put(opening,"p","Checking the Academy opening catalogue…");
 openings().then(entries=>{
  if(!active()||!body.parentNode)return;
  const {name,match,next}=book(rows,entries);
  label.textContent=name||"No named line confirmed.";
  if(!match)return;
  const last=rows[match-1];
  put(opening,"p","After "+mark(last)+" · "+edge(last.after)+" ("+last.afterText+").");
  if(next.size)put(opening,"p","Catalogue choices · "+[...next].slice(0,8).join(", ")+".");
  if(rows[match])put(opening,"p",mark(rows[match])+" leaves this catalogue. A novelty is unconfirmed.");
  for(const r of rows.slice(0,match+1)){
   button(opening,mark(r)+" · "+swing(r),()=>jump(r));
   put(opening,"p",r.san+" "+idea(new Chess(r.fen).move(r.played))+". "+(r.needsReview?explain(r):r.label+"."));
  }
 }).catch(()=>{label.textContent="Opening catalogue offline."});
 const end=rows.find(ending);
 const phases=fold(body,"Strategy"+(end?" & endgame":""));
 const middle=rows.filter(r=>+r.turn>10&&!ending(r));
 for(const s of ["w","b"]){
  const r=middle.filter(r=>r.side===s).sort((a,b)=>b.loss-a.loss)[0];
  if(!r)continue;
  put(phases,"strong",color[s]+" · Middlegame");
  const pawns=r.fen.split(" ")[0].split("/").map(rank=>rank.replace(/\d/g,n=>".".repeat(+n)));
  const files=[..."abcdefgh"].filter((_,i)=>!pawns.some(rank=>/p/i.test(rank[i])));
  if(files.length)put(phases,"p","Open files · "+files.join(", ")+". Check whether a rook can enter without being traded.");
  focusRow(phases,r,jump);
 }
 if(!middle.length)put(phases,"p","No separate middlegame identified after move 10.");
 if(end){
  put(phases,"strong","Estimated "+ending(end)+" · "+edge(end.before)+" ("+end.beforeText+")");
  const lesson=ranked.find(x=>ending(x.r))?.r||end;
  put(phases,"p","Engine estimate at the selected depth. At "+mark(lesson)+", try "+lesson.best+". "+technique(lesson));
  focusRow(phases,lesson,jump);
 }
 const root=E("gameReview"),sheet=E("analysis70").parentElement,stage=E("stage70");
 const tabs=document.createElement("div");tabs.className="tabs288";
 tabs.setAttribute("role","group");tabs.setAttribute("aria-label","Game review sections");
 const sections=["Overview","Moves","Insights","Training"];
 const tabButtons=sections.map(name=>button(tabs,name,()=>open(name.toLowerCase())));
 function open(name){
  root.dataset.reviewTab=name;
  tabButtons.forEach((b,k)=>b.setAttribute("aria-pressed",String(sections[k].toLowerCase()===name)));
  sheet.scrollTop=0;
  if(name==="moves"){
   const list=E("reviewRows"),move=list.querySelector("[aria-current]");
   if(move)list.scrollTop+=move.getBoundingClientRect().top-list.getBoundingClientRect().top-5;
  }
 }
 const sides=document.createElement("div");sides.className="sides288";
 const playerButtons=["","w","b"].map(s=>button(sides,color[s]||"All",()=>filterBy(s)));
 const graph=document.createElement("section");graph.className="lens graph288";
 const caption=put(graph,"div",null,"bar");put(caption,"b","Evaluation · White");
 const point=put(caption,"span");
 graph.append(svg);
 const cursor=document.createElementNS(svg.namespaceURI,"line");
 for(const [attr,v] of Object.entries({y1:0,y2:62,stroke:"currentColor","stroke-width":2,"vector-effect":"non-scaling-stroke"}))cursor.setAttribute(attr,v);
 svg.append(cursor);
 const slider=put(graph,"input");slider.type="range";slider.min="1";slider.max=String(rows.length);slider.step="1";
 slider.setAttribute("aria-label","Jump to move by evaluation");
 slider.onkeydown=e=>e.stopPropagation();
 slider.style.touchAction="pan-y";
 let frame=0;
 slider.oninput=()=>{
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{if(active()&&graph.isConnected){open("overview");select(+slider.value-1,false)}});
 };
 const continuation=button(top,"",()=>{if(active())walk(+continuation.dataset.ply,+continuation.dataset.step)});
 continuation.hidden=true;
 const players=counts266(rows);
 top.classList.add("overview288");
 put(top,"strong","Game accuracy");
 const scores=put(top,"div",null,"accuracy288");
 for(const p of players){
  const b=button(scores,"",()=>filterBy(p.side));
  b.disabled=!p.all;
  const player=headers[p.color];
  put(b,"span",p.color+" · "+(player&&player!=="?"?player:"Player"));
  put(b,"b",p.accuracy+" ↗");
  b.setAttribute("aria-label","Show "+p.color+" moves · "+p.accuracy+" accuracy");
 }
 const hint=put(top,"div",null,"hint288");
 const available=rows.some(r=>r.side===side);
 const drill=available?lesson253(rows,side,profile(rating,headers[side==="w"?"WhiteElo":"BlackElo"]).index,depth):null;
 hint.textContent=drill?.drill||"Compare the move played with Stockfish’s first choice.";
 const retry=()=>{
  const control=E("moment264")?.querySelector(".bar264 button");
  if(control&&!E("moment264").hidden)control.click();
  else {open("training");E("decisionLab")?.scrollIntoView({block:"start"})}
 };
 if(!temporary&&available)button(top,"Retry a decision",retry).className="wide288";
 top.append(quick);
 quick.append(tools);
 const training=document.createElement("section");training.className="lens training288";
 if(!temporary&&available)button(training,"Try on the board",retry);
 const practice=ranked.filter(({r})=>r.side===side&&r.bestU).slice(0,3);
 if(practice.length){
  const choices=fold(training,"Review your biggest swings · "+practice.length);
  for(const {r,i} of practice){
   const item=put(choices,"div",null,"hint288");
   button(item,mark(r)+" · "+r.label,()=>{
    if(!active())return;
    open("overview");select(i);
   });
   put(item,"p","What would you play instead? Look for checks, captures and threats.");
   const answer=fold(item,"Compare with Stockfish");
   answer.ontoggle=()=>{
    if(!answer.open||answer.childElementCount>1||!active())return;
    put(answer,"p",r.best+" · "+explain(r));
    put(answer,"small","Continuation · "+line(r));
   };
  }
 }
 if(!available)put(training,"p","Change My side to practice the other player’s moves.");
 const closePlan=plan(training,rows,side,jump,rating,headers[side==="w"?"WhiteElo":"BlackElo"],history,comments,depth,headers,temporary);
 const moved=[E("review140"),E("turn85")].filter(Boolean).map(el=>[el,el.parentNode,el.nextSibling]);
 for(const [el] of moved)tools.append(el);
 sheet.prepend(tabs);
 E("consequence85").after(top);
 E("reviewSummary").before(sides);
 sheet.append(body,training);
 stage.append(graph);
 open("overview");
 return {
  open,
  describe(i,mode,branch){
   const r=rows[i];
   continuation.hidden=true;
   if(!r)return;
   if(mode==="best"){
    const k=Math.max(0,branch)+1;
    if(branch<0)E("reason70").textContent=explain(r);
    if(k<r.line.length){
     continuation.textContent="Continue with "+r.line[k]+" →";
     continuation.dataset.ply=i;continuation.dataset.step=k;continuation.hidden=false;
    }
   }
  },
  update(i,filterSide="",category="All"){
   const r=rows[i];if(!r)return;
   delta.textContent=mark(r)+"   ·   "+swing(r);
   point.textContent=mark(r)+"  "+r.afterText;
   slider.value=String(i+1);slider.setAttribute("aria-valuetext",point.textContent);
   cursor.setAttribute("x1",chartX(i));cursor.setAttribute("x2",chartX(i));
   playerButtons.forEach((b,k)=>{b.disabled=k>0&&!players[k-1].all;b.setAttribute("aria-pressed",String(["","w","b"][k]===filterSide))});
  },
  clear(){
   closePlan?.();
   cancelAnimationFrame(frame);
   for(const [el,p,n] of moved.reverse())p.insertBefore(el,n?.parentNode===p?n:null);
   for(const e of [top,body,tabs,training,graph,sides])e.remove();
   delete root.dataset.reviewTab;
  }
 };
}
