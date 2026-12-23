// The launch sequence loads the existing admin features before this module.
// Keep each control and its listeners intact, including the beta review handoff.
const el = id => document.getElementById(id);
const panel = el("adminPanel"), tabs = [...panel.querySelectorAll("[data-tab116]")];
const queue = el("queue116"), inbox = el("ticketPanel");
const applications = el("betaAdmin100");
if (applications) queue.append(applications);
queue.before(el("adminButtons115"));
const discord = el("discord-channel")?.closest("section");
if (discord) el("discord116").append(discord);
else el("discord116").hidden = true;

function select(name, focus = false) {
  for (const button of tabs) {
    const active = button.dataset.tab116 === name;
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
    el(button.getAttribute("aria-controls")).hidden = !active;
    if (active && focus) button.focus({preventScroll:true});
  }
  if (name === "inbox" && !panel.hidden && panel.open) inbox.open = true;
}
for (const [index, button] of tabs.entries()) {
  button.addEventListener("click", () => select(button.dataset.tab116));
  button.addEventListener("keydown", e => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    let next;
    if (e.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    else return;
    e.preventDefault();
    select(tabs[next].dataset.tab116, true);
  });
}
el("goBeta116").onclick = () => {
  select("beta", true);
  panel.scrollIntoView({block:"start"});
};
window.addEventListener("betaReview115", () => {
  if (panel.open && !panel.hidden && el("admin115")?.open) select("beta");
}, {capture:true});
panel.addEventListener("toggle", () => {
  if (!panel.open) select("overview");
  else if (!panel.hidden) panel.scrollIntoView({block:"start"});
});
function reset() {
  panel.open = false;
  select("overview");
  for (const d of panel.querySelectorAll("details[open]")) d.open = false;
}
window.addEventListener("identityChanged", reset);
window.addEventListener("visit", ({detail}) => { if (detail !== "account") reset(); });

// Observe only a visible admin overview. The server validates the current
// session and admin role on every refresh. Nothing is stored in the browser.
import {rpc} from "./gallery.js?v=123";
function serverMonitor(){
  const box=el("server130"), body=el("serverBody130"), refresh=el("serverRefresh130");
  const visible=()=>panel.open&&!panel.hidden&&!el("overview116").hidden&&box.open&&!document.hidden&&navigator.onLine;
  let timer, revision=0, loading=false;
  const add=(root,tag,value,cls)=>{
    const item=document.createElement(tag);
    if(cls)item.className=cls;
    item.textContent=value;
    root.append(item);
    return item;
  };
  const n=(v,unit="")=>Number.isFinite(v)?v.toLocaleString()+unit:"—";
  const time=v=>new Date(v).toLocaleTimeString([],{hour:"numeric",minute:"2-digit",second:"2-digit"});
  function render(d,ms){
    const f=document.createDocumentFragment();
    const warnings=[];
    if(!d.sample||d.age>150)warnings.push("Database sampling delayed");
    if(!d.lastScanTick||Date.now()-Date.parse(d.lastScanTick)>180000)warnings.push("Fair play scheduler delayed");
    if(d.stalled)warnings.push("Manual scan needed");
    if(d.blocked)warnings.push("Database lock wait");
    if(d.clients>=d.maxClients*.8)warnings.push("Connection usage above 80%");
    if(d.deadlocks)warnings.push("Database deadlock recorded");
    add(f,"p",warnings.join(" · ")||(d.sample?"Sampled at "+time(d.sample):"Waiting for the first sample"),warnings.length?"warn130":"stamp130");
    const grid=add(f,"div","","grid130");
    const cell=(label,value,info)=>{
      const card=add(grid,"div","");
      add(card,"span",label);
      add(card,"strong",value);
      add(card,"small",info);
    };
    const windowLabel=d.span?Math.max(1,Math.round(d.span/60))+" min":"Warming up";
    cell("DB connections",n(d.clients)+" / "+n(d.maxClients),"24h peak "+n(d.peak));
    cell("Active queries",n(d.busy),n(d.blocked)+" waiting for locks");
    cell("This admin request",n(ms," ms"),"Browser round trip");
    cell("Transactions",n(d.tps," /s"),windowLabel+" · "+n(d.rollbacks)+" rolled back");
    cell("DB cache hits",n(d.hitPct,"%"),windowLabel+" · "+n(d.deadlocks)+" deadlocks");
    cell("Database size",n(Math.round(d.dbBytes/1048576*10)/10," MiB"),"Current database");
    if(d.series?.length>=2){
      const trend=add(f,"div","","trend130");
      add(trend,"span","DB connections · Last hour");
      const data=d.series, max=Math.max(1,...data);
      const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
      svg.setAttribute("viewBox","0 0 600 52");svg.setAttribute("preserveAspectRatio","none");
      svg.setAttribute("role","img");
      svg.setAttribute("aria-label",data.length+" minute samples, minimum "+Math.min(...data)+", maximum "+max+" connections");
      for(const [i,value] of data.entries()){
        const r=document.createElementNS(ns,"rect"),h=Math.max(1,50*value/max);
        r.setAttribute("x",String(10*(60-data.length+i)));r.setAttribute("width","7");
        r.setAttribute("y",String(52-h));r.setAttribute("height",String(h));
        const tip=document.createElementNS(ns,"title");tip.textContent=value+" connections";r.append(tip);svg.append(r);
      }
      trend.append(svg);
    }
    add(f,"p","Fair play · "+n(d.pending)+" queued · "+n(d.stalled)+" stalled"+
      (d.pending?" · oldest "+n(Math.ceil(d.oldest/60)," min"):"")+
      (d.lastScanTick?" · last check "+time(d.lastScanTick):""));
    add(f,"small","Updates every minute while open. Connections include database services. A rollback can be intentional.");
    body.replaceChildren(f);
  }
  async function update(){
    if(!visible()||loading)return;
    clearTimeout(timer);
    const token=++revision, start=performance.now();
    refresh.disabled=loading=true;
    if(!body.childElementCount)body.textContent="Checking server…";
    try{
      const data=await rpc("academy_server130",{});
      if(token!==revision||!visible())return;
      if(!data?.maxClients)throw Error();
      render(data,Math.round(performance.now()-start));
    }catch{
      if(token===revision)body.textContent="Server data unavailable. Try refreshing.";
    }finally{
      if(token===revision){
        refresh.disabled=loading=false;
        if(visible())timer=setTimeout(update,60000);
      }
    }
  }
  function stop(){
    revision++;
    clearTimeout(timer);
    refresh.disabled=loading=false;
    body.replaceChildren();
  }
  function sync(){
    if(visible())update();
    else {
      stop();
      if(box.open&&!navigator.onLine)body.textContent="Reconnect to check the server.";
    }
  }
  const observer=new MutationObserver(sync);
  for(const node of [panel,el("overview116"),box])
    observer.observe(node,{attributes:true,attributeFilter:["open","hidden"]});
  refresh.onclick=update;
  el("adminRefresh").addEventListener("click",update);
  document.addEventListener("visibilitychange",sync);
  for(const event of ["online","offline"])window.addEventListener(event,sync);
  window.addEventListener("identityChanged",stop);
  window.addEventListener("pagehide",stop);
}
serverMonitor();

export function renderSummary(d, {node,flag,country}) {
    const root=el("adminStats"), extra=el("breakdown116")||root;
    root.replaceChildren();
    extra.replaceChildren();
    function group(label,values,target=extra){
      const block=node("section","","statBlock116");
      const grid=node("div","","adminGrid");
      for(const [name,value,code] of values){
        const metric=node("div","","adminMetric");
        const caption=node("span",name);
        if(code)caption.prepend(flag(code));
        metric.append(caption,node("strong",value.toLocaleString()));
        grid.append(metric);
      }
      block.append(node("h3",label),grid);
      target.append(block);
      return block;
    }
    group("Right now",[["Online",d.online],["Signed in",d.members],["Live games",d.playing],["In queue",d.waiting]],root);
    group("Last 24 hours",[["New verified accounts",d.newAccounts],["Accounts synced",d.synced],["Games completed",d.results.today]]);
    group("Community",[["Verified accounts",d.accounts],["Player profiles",d.profiles],["Cloud saves",d.saved]]);
    group("Completed games",[["All games",d.results.total],["Rated",d.results.rated],["Draws",d.results.draws],["Checkmates",d.results.mates],["Timeouts",d.results.timeouts]]);
    const regions=Object.entries(d.regions||{}).sort((a,b)=>b[1]-a[1]).map(([code,n])=>[country(code),n,code]);
    const section=group("Player regions",regions);
    section.append(node("small",regions.length?"Self-reported by players":"No regions shared yet."));
    el("adminStatus").textContent="Updated "+new Date().toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
}
