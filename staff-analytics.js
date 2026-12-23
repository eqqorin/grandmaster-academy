import {features,sessionCodes,request,health,add} from "./analytics115.js?v=125";
import {areas,metrics} from "./health123.js?v=123";
function renderHealth(root,rows,add){
  root.replaceChildren();
  if(!rows.length){
    add(root,"p","","No signed-in player samples in the last 24 hours.");
    return;
  }
  const sum=(list,field)=>list.reduce((n,x)=>n+x[field],0);
  const by=type=>rows.filter(x=>x.metric===type);
  const calls=by("rpc"), slow=by("slow");
  const incidents=rows.filter(x=>["error","rejection","failure","discard"].includes(x.metric));
  const n=sum(calls,"count"), recent=sum([...incidents,...slow,...by("stall")],"recent");
  const grid=add(root,"div","healthGrid123");
  function stat(label,value){
    const card=add(grid,"div");
    add(card,"small","",label);add(card,"strong","",String(value));
  }
  stat("Errors",sum(incidents.filter(x=>x.metric!=="discard"),"count"));
  stat("Slow calls",sum(slow,"count"));
  stat("Avg. API",n?Math.round(sum(calls.map(x=>({v:x.count*x.avg})),"v")/n)+" ms":"—");
  stat("Peak API",n?Math.max(...calls.map(x=>x.peak))+" ms":"—");
  add(root,"p",recent?"signal123":"",recent?
    recent+" warning"+(recent===1?"":"s")+" in the last hour.":"No warnings in the last hour.");
  const list=add(root,"div","signals123");
  for(const row of rows.slice().sort((a,b)=>Number(a.metric==="rpc")-Number(b.metric==="rpc")||b.recent-a.recent||b.count-a.count)){
    const line=add(list,"div");
    const label=add(line,"div");
    add(label,"b","",metrics[row.metric]);
    add(label,"small","",areas[row.area]+" · "+row.recent+" in the last hour");
    const value=add(line,"div");
    add(value,"b","",row.count.toLocaleString());
    if(row.peak)add(value,"small","",row.peak.toLocaleString()+" ms peak");
  }
}

export function mountHealth123(panel,send,add){
  const box=add(panel,"details","health123");
  add(box,"summary","","Site performance · Last 24 hours");
  const state=add(box,"div","healthLine123");
  const update=add(state,"small");
  update.setAttribute("role","status");
  const button=add(state,"button","","Refresh performance");
  const report=add(box,"div");
  add(box,"p","","Updates every minute while open. Counts include consenting member sessions only. Stalls last at least 200 ms. A discarded tab can indicate memory pressure. Browsers cannot report every crash or failed request.");
  let timer;
  const watching=()=>box.open&&box.isConnected&&!document.hidden&&!window.inMatch;
  async function load(){
    clearTimeout(timer);
    if(!watching()||button.disabled)return;
    button.disabled=true;
    update.textContent="Checking…";
    try{
      const data=await send("report",{});
      if(!watching())return;
      if(!Array.isArray(data?.rows))throw Error();
      renderHealth(report,data.rows,add);
      update.textContent="Updated "+new Date(data.at).toLocaleTimeString();
    }catch{
      update.textContent="Performance data unavailable.";
      report.replaceChildren();
    }finally{
      button.disabled=false;
      if(watching())timer=setTimeout(load,60000);
    }
  }
  button.onclick=load;
  box.ontoggle=load;
  // Abort listeners when switching dashboards or dismissing this dialog.
  const onVisibility=()=>{if(!document.hidden&&box.open)load();};
  const host=panel.closest("dialog");
  if(host){
    const observer=new MutationObserver(()=>{
      if(box.isConnected)return;
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange",onVisibility);
    });
    observer.observe(host,{childList:true,subtree:true});
    document.addEventListener("visibilitychange",onVisibility);
  }
}
function metric(parent,label,n) {
  const card = add(parent,"div","metric115");
  add(card,"span","",label);
  add(card,"strong","",num(n));
}
function row(parent,label,n,total) {
  const line = add(parent,"div","usageRow115");
  add(line,"span","",label);
  add(line,"strong","",num(n));
  add(line,"span","share115",percent(n,total));
  const bar = add(line,"progress");
  bar.max = total || 1;
  bar.value = n;
  bar.setAttribute("aria-hidden","true");
}
const groups125 = {
  all:["All players","Everyone with recorded activity, excluding admins and guests."],
  organic:["Organic","Players with no paid beta application on file."],
  beta:["Paid beta","Accepted testers, including those still awaiting payout."],
  applicants:["Applicants","Pending, declined or unselected applicants."]
};
function render(panel,data,group,days) {
  const range = data.from === data.to ? date(data.to) : date(data.from)+" – "+date(data.to);
  panel.replaceChildren();
  add(panel,"p","usageRange115",range+" UTC · "+groups125[group][1]);
  const numbers = add(panel,"div","usageStats115");
  metric(numbers,"Active players",data.active);
  metric(numbers,"Returning",data.returning);
  metric(numbers,"Active today",data.today);
  if (!data.active) {
    add(panel,"p","usageEmpty115","No recorded activity for this group and date range.");
  }
  const block=add(panel,"div","usageCard115 retention125");
  add(block,"h3","","Player retention");
  add(block,"p","","New profiles seen on signup day that returned on each exact day. Only finished UTC days count.");
  const retention=add(block,"div","usageRetention115");
  for (const d of [1,7,30]) {
    const eligible=data["eligible"+d], returned=data["back"+d];
    const box=add(retention,"div");
    add(box,"span","","Day "+d);
    add(box,"strong","",percent(returned,eligible));
    add(box,"small","",eligible ? num(returned)+" of "+num(eligible) : days<=d+1 ? "Widen range" : "Waiting");
  }
  if (days<=31) add(block,"p","","Choose Last 90 days to include profiles old enough for Day 30.");
  else if(!data.eligible30) add(block,"p","","Waiting means no tracked signup has had that full day yet.");
  const grid=add(panel,"div","usageGrid115");
  const left=add(grid,"div","usageCard115");
  add(left,"h3","","First session");
  const s=data.session, closed=s.home+s.browsed+s.started+s.completed;
  add(left,"p","",num(closed)+" ended · "+num(s.ongoing)+" in progress");
  if (closed) {
    row(left,"No activity selected",s.home,closed);
    row(left,"Browsed only",s.browsed,closed);
    row(left,"Started without finishing",s.started,closed);
    row(left,"Finished an activity",s.completed,closed);
    if (data.exits.length) {
      const breakdown=add(left,"details","usageDefinitions115 exits125");
      add(breakdown,"summary","","Where players stopped");
      add(breakdown,"p","","Last category at the furthest step reached before leaving.");
      for (const f of data.exits) {
        const line=add(breakdown,"div","exit125");
        const label=add(line,"span");
        add(label,"span","",features.get(f.code)||sessionCodes.get(f.code)||"Other");
        add(label,"small","",f.stage===1?" · Browsed":" · Started");
        add(line,"strong","",num(f.players));
      }
    }
  } else {
    add(left,"p","usageHint125","First visits are recorded for new profiles from "+date(data.sessionFrom)+".");
  }
  add(left,"p","usageHint125","Sessions end after 30 minutes of inactivity. Tracking begins after profile setup.");
  const right=add(grid,"div","usageCard115");
  add(right,"h3","","On return visits");
  add(right,"p","","Distinct returning players who used each feature on a later UTC day.");
  if (!data.returnFeatures.length) add(right,"p","usageHint125","No return-day feature use recorded yet.");
  for (const f of data.returnFeatures) row(right,features.get(f.code)||"Other",f.players,data.returning);

  const all=add(panel,"details","usageDefinitions115");
  add(all,"summary","","Signup progress and all activity");
  const extra=add(all,"div","usageGrid115");
  const progress=add(extra,"div","usageCard115");
  add(progress,"h3","","New player progress");
  if (data.new) {
    row(progress,"Seen on signup day",data.new,data.new);
    row(progress,"Played or trained",data.started,data.new);
    row(progress,"Returned after starting",data.back,data.new);
    add(progress,"p","","Started on signup day, then returned any later day in this range.");
  } else add(progress,"p","","No new profiles recorded on signup day.");
  const popular=add(extra,"div","usageCard115");
  add(popular,"h3","","Most used features");
  add(popular,"p","","Share of all active players.");
  if (!data.features.length) add(popular,"p","usageHint125","No recorded feature use.");
  for (const f of data.features) row(popular,features.get(f.code)||"Other",f.players,data.active);

  const notes=add(panel,"details","usageDefinitions115");
  add(notes,"summary","","How these numbers work");
  add(notes,"p","","The date range selects profile creation dates for retention and first sessions, and activity dates for feature use. Today is still in progress. A return requires a recorded visit on an earlier UTC day within the 90-day history.");
  add(notes,"p","","Organic means no beta application on file. Paid beta includes all accepted testers, whether paid yet or not. Other applicants are separate. Current enrollment applies to the entire period.");
  add(notes,"p","","First sessions start with activity recorded within 30 minutes of profile creation on signup day. Each ended session counts once at its furthest step. Finishing includes solving a puzzle, completing an exercise or finishing a game. Players may return later.");
  add(notes,"p","","Board interactions, lessons and games count as starts. Other features count screen visits or chat send attempts. Guests and admins are excluded. Privacy settings, offline use and older apps can leave gaps.");
}

export function mountAnalytics115(root) {
  if (!root.isConnected) return;
  const panel = document.createElement("div");
  panel.className = "analytics115";
  root.replaceChildren(panel);
  mountHealth123(panel,health,add);
  const controls = add(panel,"div","usageControls115");
  const label = add(controls,"label","","Date range");
  const select = add(add(label,"span","rangeSelect115"),"select");
  for (const days of [1,7,30,90]) {
    add(select,"option","",days === 1 ? "Today" : "Last "+days+" days").value = days;
  }
  select.value = "90";
  const groupLabel = add(controls,"label","","Player group");
  const group = add(add(groupLabel,"span","rangeSelect115"),"select");
  for (const [key,[title]] of Object.entries(groups125)) add(group,"option","",title).value=key;
  const refresh = add(controls,"button","","Refresh");
  const note = add(panel,"p","usageStatus115");
  note.setAttribute("role","status");
  const results = add(panel,"div","usageResults115");
  let generation = 0;
  async function load() {
    const id = ++generation;
    const current = () => id === generation && root.isConnected && panel.parentNode === root;
    results.replaceChildren();
    note.textContent = "Loading player activity…";
    refresh.disabled = true;
    try {
      const data = await request("report",{days:Number(select.value),group:group.value});
      if (!current()) return;
      if (!Number.isInteger(data?.active) || !Array.isArray(data.features)) throw Error();
      render(results,data,group.value,Number(select.value));
      note.textContent = "";
    } catch {
      if (!current()) return;
      results.replaceChildren();
      note.textContent = "Analytics unavailable. Check your admin sign-in and connection, then refresh.";
    } finally {
      if (current()) refresh.disabled = false;
    }
  }
  select.onchange = group.onchange = refresh.onclick = load;
  return load();
}
const num = n => n.toLocaleString();
const percent = (n,total) => total ? Math.round(100*n/total)+"%" : "—";
const date = iso => new Date(iso+"T00:00:00Z").toLocaleDateString(undefined,{
  timeZone:"UTC",month:"short",day:"numeric",year:"numeric"
});
