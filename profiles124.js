import { openings } from "./library-data.js?v=76";
import {splits} from "./metrics200.js";
import { Chess, DEFAULT_POSITION } from "./assets/chess.mjs";
import { history99, indexOpenings, openingGroups, summarize } from "./coach99.js?v=170";
import { get, today, scope } from "./state84.js?v=84";
import { pool } from "./clocks.js?v=94";

const clocks=["Bullet","Blitz","Rapid","Classical","Daily"];
const plus=n=>n>0?"+"+n:String(n);
const count=(n,label)=>n+" "+label+(n===1?"":"s");
const day=stamp=>Number.isFinite(Date.parse(stamp))?
  new Date(stamp).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}):"";
function add(root,tag,text="",cls=""){
  const node=document.createElement(tag);
  if(tag==="button")node.type="button";
  node.textContent=text;
  if(cls)node.className=cls;
  root.append(node);
  return node;
}
function stat(root,label,value){
  const line=add(root,"div");
  add(line,"small",label);add(line,"b",value);
}
function vector(root,tag,attrs){
  const node=document.createElementNS("http://www.w3.org/2000/svg",tag);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
  root.append(node);
  return node;
}

// The actual range input handles touch, arrow keys and screen readers. The
// drawing follows its value, including the point before the first result.
function plot(root,points,absolute){
  const box=add(root,"div","","plot124");
  box.dir="ltr";
  const svg=vector(box,"svg",{viewBox:"0 0 500 112",preserveAspectRatio:"none","aria-hidden":true});
  const values=points.map(p=>p.rating),hi=Math.max(...values),lo=Math.min(...values);
  const x=i=>i*500/(points.length-1);
  const xy=values.map((v,i)=>x(i)+","+(hi===lo?56:103-94*(v-lo)/(hi-lo)));
  for(const y of [9,56,103])vector(svg,"path",{d:"M0 "+y+"H500",stroke:"var(--ui-line)"});
  vector(svg,"polygon",{points:"0,112 "+xy.join(" ")+" 500,112",fill:"currentColor",opacity:".10"});
  vector(svg,"polyline",{points:xy.join(" "),stroke:"currentColor","stroke-width":2.5,fill:"none","vector-effect":"non-scaling-stroke"});
  const line=vector(svg,"path",{stroke:"currentColor","stroke-dasharray":"4 3"});
  const dot=add(box,"i"),slider=add(box,"input");
  slider.type="range";slider.min="0";slider.max=String(points.length-1);slider.value=slider.max;
  slider.setAttribute("aria-label",absolute?"Rating history by game":"Rating changes by game");
  const label=add(root,"output","","reading124");
  function show(){
    const i=slider.valueAsNumber,p=points[i];
    dot.style.left=100*i/(points.length-1)+"%";
    dot.style.top=Number(xy[i].split(",")[1])*100/112+"%";
    line.setAttribute("d","M"+x(i)+" 0V112");
    const descr=i?[day(p.stamp),"Game "+i,(absolute?p.rating:plus(p.rating))+" Elo","Δ "+plus(p.delta)].filter(Boolean):
      [absolute?"Before this run":"Starting change",p.rating+" Elo"];
    label.textContent=descr.join(" · ");
    slider.setAttribute("aria-valuetext",label.textContent);
  }
  slider.oninput=show;
  slider.onpointermove=e=>{
    if(e.pointerType!=="mouse"||e.buttons)return;
    const rect=svg.getBoundingClientRect();
    slider.value=String(Math.round((e.clientX-rect.left)/rect.width*(points.length-1)));
    show();
  };
  show();
}

// The overall Elo is updated separately from clock ratings. Public games
// contain only the clock delta. Never treat it as a change in overall Elo.
function publicSeries(games){
  const series={};
  for(const g of games.slice().reverse()){
    if(!g.rated||!Number.isFinite(g.change))continue;
    const pace=pool(g.seconds,g.inc),row=series[pace]??={points:[],rating:0};
    row.rating+=g.change;
    row.points.push({rating:row.rating,stamp:g.stamp,delta:g.change});
  }
  return series;
}
function rating(root,series,absolute,rpc,active){
  const available=clocks.filter(k=>series?.[k]?.points?.length&&Number.isFinite(series[k].rating));
  root.replaceChildren();
  const header=add(root,"div","","cap124");
  add(header,"h3",absolute?"Rating history":"Rating changes");
  if(!available.length){
    add(root,"p",absolute?"Finish a rated game to start your chart.":"No rated games on this page.");
    return;
  }
  let selected=available.slice().sort((a,b)=>Date.parse(series[b].points.at(-1).stamp)-Date.parse(series[a].points.at(-1).stamp))[0];
  const tabs=[];
  if(available.length===1)add(header,"b",selected);
  else{
    const options=add(root,"div","","clockTabs124");
    options.setAttribute("role","group");
    options.setAttribute("aria-label","Rating time control");
    for(const pace of available){
      const button=add(options,"button",pace);
      tabs.push(button);
      button.onclick=()=>{selected=pace;draw();};
    }
  }
  const body=add(root,"div");
  function draw(){
    for(const tab of tabs)tab.setAttribute("aria-pressed",String(tab.textContent===selected));
    const pace=selected,row=series[pace],points=row.points;
    body.replaceChildren();
    const start=points[0].rating-points[0].delta;
    const high=Math.max(start,...points.map(p=>p.rating));
    const full=absolute&&row.games===points.length;
    const stats=add(body,"div","","metrics124");
    stat(stats,absolute?"Current":"Net change",absolute?row.rating:plus(row.rating));
    stat(stats,absolute?(full?"Highest":"Recent high"):"Best gain",absolute?high:plus(high));
    stat(stats,"Games",points.length);
    plot(body,[{rating:start},...points],absolute);
    add(body,"small",absolute?(full?"Only you · All rated "+pace+" games":"Only you · Last "+points.length+" rated "+pace+" games"):
      "Cumulative "+pace+" Elo change on this page");
    if(!absolute||full||row.games<=points.length||row.exhausted)return;
    const older=add(body,"button","Show earlier games");
    older.disabled=!!row.busy;
    older.onclick=async()=>{
      row.busy=older.disabled=true;older.textContent="Loading…";
      try{
        // The trend endpoint starts with 40 samples per clock. A filtered
        // first page gives the exact (timestamp, id) cursor for older games.
        const fetchPage=cursor=>rpc("academy_game_log",{mode:"rated",pace,
          before_time:cursor?.stamp||null,before_id:cursor?.id||null});
        if(!row.cursor){
          const first=await fetchPage();
          if(!active())return;
          const current=first.trends?.[pace];
          if(row.games!==current?.games||row.rating!==current.rating||!first.games?.length)throw Error();
          row.cursor=first.games.at(-1);
        }
        const earlier=await fetchPage(row.cursor);
        if(!active())return;
        if(!Array.isArray(earlier.games)||earlier.games.some(g=>g.pool!==pace||!Number.isFinite(g.change)))throw Error();
        let value=start;
        const batch=earlier.games.map(g=>{
          const closing=value;value-=g.change;
          return {rating:closing,delta:g.change,stamp:g.stamp};
        });
        row.points=batch.reverse().concat(points);
        row.cursor=earlier.games.at(-1);
        row.exhausted=!earlier.more;
        row.busy=false;
        if(selected===pace)draw();
      }catch{
        row.busy=false;
        if(selected===pace){
          draw();
          body.querySelector("button").textContent="Retry earlier games";
        }
      }
    };
  }
  draw();
}

let book;
async function repertoire(root,games,page){
  add(root,"h3","Opening repertoire");
  const note=add(root,"small",games.length?"Matching opening lines…":"Play a public game to build an opening record.");
  if(!games.length)return;
  let index;
  try{index=book??=indexOpenings(await openings());}catch{index=new Map();}
  if(!root.isConnected||window.inMatch)return;
  // Replaying a full page in a single task can starve mobile input. Give the
  // browser a chance to paint or navigate away between games.
  const groups=new Map();
  for(const game of games){
    await new Promise(resolve=>setTimeout(resolve,0));
    if(!root.isConnected||window.inMatch)return;
    const [line]=openingGroups([{moves:game.moves.slice(0,24).join(" "),start:DEFAULT_POSITION,
      side:game.white?"w":"b",result:game.result}],index);
    if(!line)continue;
    const key=line.side+"|"+line.name;
    if(!groups.has(key))groups.set(key,line);
    else for(const field of ["games","wins","draws","losses"])groups.get(key)[field]+=line[field];
  }
  const rows=[...groups.values()].sort((a,b)=>b.games-a.games),total=rows.reduce((n,r)=>n+r.games,0);
  if(!total){note.textContent="No opening with moves from both sides on this page.";return;}
  note.textContent=(page?"Page "+(page+1):"Recent public games")+" · "+count(total,"game")+" · W / D / L";
  const first=rows[0];
  const favorite=first.games>=2&&first.games!==rows[1]?.games;
  const list=add(root,"ol","","lines124");
  for(const row of rows){
    const item=add(list,"li");
    const label=add(item,"div");
    add(label,"strong",row.name);
    add(label,"small",(row.side==="w"?"White":"Black")+(favorite&&first===row?" · Favorite":"")+" · "+Math.round(row.games/total*100)+"% played · "+Math.round(row.wins/row.games*100)+"% wins");
    add(item,"b",[row.wins,row.draws,row.losses].join(" / "));
  }
  if(rows.length>3){
    list.classList.add("short124");
    const toggle=add(root,"button","All openings ("+rows.length+")");
    toggle.setAttribute("aria-expanded","false");
    toggle.onclick=()=>{
      const short=list.classList.toggle("short124");
      toggle.setAttribute("aria-expanded",String(!short));
      toggle.textContent=short?"All openings ("+rows.length+")":"Show fewer";
    };
  }
}

function explorer200(root,games){
  const box=add(root,"details","","explore200");
  add(box,"summary","Explore moves & time controls");
  const data=[];
  for(const g of games){
    const board=new Chess(),moves=[];
    try{
      for(const move of g.moves.slice(0,24))moves.push(board.move(move).san);
    }catch{continue;}
    if(!moves.length)continue;
    const clock=g.seconds>=86400?g.seconds/86400+" d/move":g.seconds/60+" + "+g.inc;
    data.push({clock,side:g.white?"White":"Black",moves,outcome:g.outcome});
  }
  const select=(name,values)=>{
    const input=add(box,"select");
    input.setAttribute("aria-label",name);
    add(input,"option",name).value="";
    for(const label of values)add(input,"option",label).value=label;
    return input;
  };
  const time=select("All clocks",new Set(data.map(g=>g.clock)));
  const side=select("Both colors",["White","Black"]);
  const result=add(box,"div");
  let path=[];
  function draw(){
    result.replaceChildren();
    const rows=splits(data,time.value,side.value,path);
    const total=rows.reduce((n,r)=>n+r.n,0);
    const wins=rows.reduce((n,r)=>n+r.W,0);
    if(path.length){
      if(path.length>1)add(result,"button","Start position").onclick=()=>{path=[];draw()};
      add(result,"button","← Back").onclick=()=>{path.pop();draw()};
      add(result,"p",path.map((m,i)=>i%2?m:(i/2+1)+". "+m).join(" "));
    }
    if(!total){add(result,"p",path.length?"End of recorded line.":"No matching games on this page.");return}
    const draws=rows.reduce((n,r)=>n+r.D,0);
    const points=wins+draws/2;
    add(result,"p","Score "+points+" / "+total+" · "+Math.round(100*points/total)+"% including draws");
    add(result,"p",total+" with a next move · "+Math.round(100*wins/total)+"% wins");
    add(result,"small",(path.length%2?"Black":"White")+" to move · Player W / D / L · This page, first 12 moves");
    for(const r of rows){
      const button=add(result,"button",r.move+"   ·   "+r.win+"% wins   ·   "+[r.W,r.D,r.L].join(" / "));
      button.onclick=()=>{path.push(r.move);draw()};
    }
  }
  time.onchange=side.onchange=()=>{path=[];draw()};
  draw();
}

function tactics(root,p,mine){
  root.replaceChildren();
  add(root,"h3","Tactical profile");
  const reviews=mine?history99(get("memory85",[]),today()).slice(0,20):[];
  const {skills}=summarize(reviews);
  const topics={mate:"Mate in one",check:"Checks",capture:"Captures"};
  const rows=Object.keys(topics).map(k=>skills[k]).filter(s=>s.n).sort((a,b)=>a.missed/a.n-b.missed/b.n);
  if(!rows.length){
    const lost=p.recent.filter(g=>g.reason==="Checkmate"&&g.outcome==="L").length;
    add(root,"small","Checkmates in the public games shown");
    const stats=add(root,"div","","metrics124");
    stat(stats,"Delivered",p.recent.filter(g=>g.reason==="Checkmate"&&g.outcome==="W").length);
    stat(stats,"Conceded",lost);
    if(mine){
      add(root,"p","Review a game to see missed tactics and your strongest patterns.");
      add(root,"button","Game review").onclick=()=>window.page("gameReview");
    }else if(lost)add(root,"p","Watch for mating threats and check the king’s escape squares.");
    else add(root,"p","Detailed review statistics are private.");
    return;
  }
  add(root,"small","Only you · "+count(reviews.length,"review")+" · Missed chances");
  for(const row of rows){
    const item=add(root,"div","","skill124");
    add(item,"strong",topics[row.skill]);
    add(item,"span",row.missed+" / "+row.n);
  }
  const good=rows.find(s=>s.n>=3&&s.missed/s.n<=.25),weak=rows.at(-1);
  if(good)add(root,"small","Strength · "+topics[good.skill]);
  if(weak.missed&&weak!==good)add(root,"small","Practice · "+topics[weak.skill]);
  else if(!weak.missed)add(root,"small","No missed chances in these categories.");
  add(root,"button","Open my coach").onclick=()=>window.page("coach");
}

export function mountProfile124(head,p,verified,donut,rpc,page){
  const owner=window.academyLocalProfile;
  const active=()=>head.isConnected&&!window.inMatch&&owner===window.academyLocalProfile;
  const grid=add(head,"div","","profileGrid124");
  const record=add(grid,"section");
  add(record,"h3","Public record");
  record.append(donut);
  const stats=add(record,"div","","metrics124");
  stat(stats,"Win rate",p.games?(100*p.wins/p.games).toFixed(1)+"%":"—");
  stat(stats,"Mate wins",p.mates);
  const graph=add(grid,"section"),lines=add(grid,"section"),skills=add(grid,"section");
  const cabinet=add(head,"section","","cabinet124");
  const label=add(cabinet,"div","","cap124");
  add(label,"h3","Achievement cabinet");
  add(label,"button","Career & medals").onclick=()=>window.openRatedCareer(p.handle);
  const fallback=add(cabinet,"small","No featured achievements yet.","noPins124");
  repertoire(lines,p.recent,page);
  if(p.recent.length){
    const launch=add(lines,"button","Explore moves & time controls");
    launch.onclick=()=>{
      if(!active())return;
      launch.remove();
      explorer200(lines,p.recent);
      lines.querySelector(".explore200").open=true;
    };
  }
  rating(graph,publicSeries(p.recent),false,rpc,active);
  tactics(skills,p,false);
  verified.then(async mine=>{
    if(!mine||!active()||!owner||owner==="guest"||scope!=="gm84:"+owner+":")return;
    fallback.textContent="Choose up to three rewards to feature here.";
    add(label,"button","Manage rewards").onclick=()=>(globalThis.academyViews ?? document).querySelector('[data-open115="rewards"]')?.click();
    tactics(skills,p,true);
    try{
      const data=await rpc("academy_game_log",{mode:"rated"});
      if(active()&&data?.trends)rating(graph,data.trends,true,rpc,active);
    }catch{/* Public statistics stay available if the private log is offline. */}
  }).catch(()=>{});
}
