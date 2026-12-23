import { rpc } from "./gallery.js?v=123";

const weekdays=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const calendar=new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",timeZone:"UTC"});
function range(monday,offset=0){
  const start=Date.parse(monday+"T00:00:00Z")+offset*86400000;
  return calendar.format(start)+" – "+calendar.format(start+6*86400000);
}
function add(parent,tag,cls,text=""){
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  el.textContent=text;
  if(tag==="button")el.type="button";
  parent.append(el);
  return el;
}
function cup(parent){
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
  const path=document.createElementNS(ns,"path");
  svg.setAttribute("viewBox","0 0 32 32");
  svg.setAttribute("aria-hidden","true");
  path.setAttribute("d","M8 4h16v7c0 6-4 10-8 10s-8-4-8-10zM8 7H3q0 9 7 9m14-9h5q0 9-7 9m-6 5v6m-6 1h12M16 8l-2 4 2 3 2-3z");
  svg.append(path);
  parent.append(svg);
}

// Use the Academy's ranked clock and move validation. rush.js automatically
// resumes on navigation when Ranked is selected, so do not start twice.
async function play(panel,button,feedback){
  button.disabled=true;
  try{
    await import("./rush.js?v=185");
    if(!panel.isConnected||!button.isConnected)return;
    const page=document.getElementById("rush");
    const start=document.getElementById("rushStart");
    const setup=document.getElementById("rushSetup88");
    if(page.classList.contains("running88")){
      panel.closest("dialog")?.close();
      return;
    }
    if(start.disabled){
      feedback.textContent="A run is loading. Try again in a moment.";
      return;
    }
    panel.closest("dialog")?.close();
    // Select Ranked after navigation so the Start action handles both new
    // and existing runs in a single server call, preserving any open run.
    const field=name=>setup.elements.namedItem(name);
    field("kind").value="practice";
    window.page("rush");
    if(page.classList.contains("hidden")||page.classList.contains("running88"))return;
    field("mode").value="3";
    field("phase").value="mixed";
    field("kind").value="ranked";
    setup.querySelector('[value="ranked"]').dispatchEvent(new Event("change",{bubbles:true}));
    if(!start.disabled)start.click();
  }catch{
    if(panel.isConnected)feedback.textContent="Couldn’t open Academy Tactics Trial. Reconnect and try again.";
  }finally{
    button.disabled=false;
  }
}

function standings(panel,data,reload){
  const tools=add(panel,"div","cupTools115");
  const current=add(tools,"button","","This week");
  const previous=add(tools,"button","","Last week");
  const refresh=add(tools,"button","cupRefresh115","Refresh");
  refresh.onclick=reload;
  const board=add(panel,"div","cupBoard115");
  board.setAttribute("aria-live","polite");
  function draw(last){
    current.setAttribute("aria-pressed",String(!last));
    previous.setAttribute("aria-pressed",String(last));
    const leaders=last?data.previous:data.current;
    board.replaceChildren();
    if(!leaders.length){
      add(board,"p","cupEmpty115",last?"No scores last week.":"No scores yet. Solve one puzzle to take the lead.");
      return;
    }
    if(last){
      const winners=leaders.filter(row=>row.place===1);
      const heading=add(board,"div","cupWinners115");
      cup(heading);
      const meta=add(heading,"div");
      add(meta,"small","",range(data.monday,-7)+" · Weekly Champion"+(winners.length>1?"s":""));
      add(meta,"strong","",winners.map(row=>row.handle).join(", "));
    }
    const table=add(board,"table");
    table.setAttribute("aria-label",last?"Last week’s final standings":"This week’s standings");
    const head=add(add(table,"thead"),"tr");
    for(const label of ["Rank","Player","Days","Points"])add(head,"th","",label).scope="col";
    const body=add(table,"tbody");
    for(const row of leaders){
      const tr=add(body,"tr",row.mine?"cupMine115":"");
      if(row.place===1)tr.classList.add("cupFirst115");
      add(tr,"td","","#"+row.place);
      const name=add(tr,"td","",row.handle);
      if(row.mine)add(name,"span",""," · You");
      add(tr,"td","",String(row.days));
      add(tr,"td","",String(row.points));
    }
    if(leaders.length>=25)add(board,"small","cupLimit115","Top 25 places and your rank");
  }
  current.onclick=()=>draw(false);
  previous.onclick=()=>draw(true);
  draw(false);
}

function content(panel,data,reload){
  const mine=data.current.find(row=>row.mine);
  const card=add(panel,"div","cupCard115");
  const heading=add(card,"div","cupHeading115");
  cup(heading);
  const info=add(heading,"div");
  add(info,"small","",range(data.monday)+" · Pacific");
  add(info,"strong","",mine?"Rank #"+mine.place+" · "+mine.points+(mine.points===1?" point":" points"):"Your daily bests");
  const strip=add(card,"div","cupStrip115");
  strip.setAttribute("role","group");
  strip.setAttribute("aria-label","Your best scores by day");
  weekdays.forEach((day,i)=>{
    const cell=add(strip,"div");
    if(data.day===i+1)cell.setAttribute("aria-current","date");
    add(cell,"small","",day);
    add(cell,"strong","",data.bests[i+1]??"–");
  });
  add(card,"p","","Play ranked 3-minute Tactics Trial with mixed puzzles. Each solve earns one point. Only your best run each day counts.");
  const active=document.getElementById("rush")?.classList.contains("running88");
  const label=active?"Return to run":data.active?"Resume ranked run":"Play 3-minute Tactics Trial";
  const button=add(card,"button","cupPlay115",label);
  const feedback=add(card,"p","cupFeedback115",data.active==="other"?"Finish your other ranked run before starting a Cup run.":"");
  feedback.setAttribute("role","status");
  button.onclick=()=>play(panel,button,feedback);
  const rules=add(panel,"p","cupRules115");
  rules.append("Runs count on the day they finish. At midnight Pacific each Monday, everyone tied for first earns the ");
  add(rules,"strong","","Weekly Champion");
  rules.append(" title.");
  standings(panel,data,reload);
}

export function mountWeekly115(root){
  const panel=document.createElement("div");
  panel.className="weekly115";
  root.replaceChildren(panel);
  const live=()=>root.isConnected&&panel.parentElement===root;
  let timer;
  const observer=new MutationObserver(()=>{
    if(!live()){
      clearTimeout(timer);
      observer.disconnect();
    }
  });
  observer.observe(root,{childList:true});
  if(root.parentElement)observer.observe(root.parentElement,{childList:true});
  async function load(){
    clearTimeout(timer);
    panel.replaceChildren();
    const status=add(panel,"p","cupEmpty115","Loading Cup standings…");
    status.setAttribute("role","status");
    try{
      const data=await rpc("academy_weekly115",{});
      if(!live())return;
      if(data?.error==="membership"){
        status.textContent="Verify your email and choose a player name to enter the Cup.";
        return;
      }
      panel.replaceChildren();
      content(panel,data,load);
      // Use next Pacific midnight from the server, even across DST changes.
      if(data.refreshMs>0)timer=setTimeout(()=>{if(live())load();},data.refreshMs+500);
    }catch{
      if(!live())return;
      panel.replaceChildren(status);
      status.textContent="Cup standings unavailable. Check your connection and try again.";
      add(panel,"button","","Try again").onclick=load;
    }
  }
  return load();
}

export { play as playCup117 };
