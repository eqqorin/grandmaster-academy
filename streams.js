import { project, publishable } from "./config.js?v=warm1";
import { access } from "./account.js?v=cloud61";
import { names, parseLink, destinations } from "./broadcasts.js?v=78";

const el = id => document.getElementById(id);
const endpoint = project + "/rest/v1/academy_channels";
const unavailable = "Use a public HTTPS link for a Twitch or Kick channel, a specific YouTube video or live event, or a Vimeo video.";
let selected = null, revision = 0, inventory = [];
function add(parent, tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  parent.append(item);
  return item;
}
function stop() {
  selected = null;
  el("screen78").replaceChildren();
  el("player78").hidden = true;
}
function resize() {
  if (!selected) return;
  const screen = el("screen78"), {platform, label, urls} = selected;
  if (platform === "twitch" && screen.clientWidth < 400) {
    screen.replaceChildren();
    el("playerStatus78").textContent = "Twitch needs more room. Rotate your phone or open the channel on Twitch.";
    return;
  }
  if (screen.childElementCount) return;
  const frame = document.createElement("iframe");
  frame.title = label + " on " + names[platform];
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frame.allow = "fullscreen; encrypted-media; picture-in-picture";
  frame.allowFullscreen = true;
  frame.src = urls.iframe;
  screen.append(frame);
  el("playerStatus78").textContent = "If playback is unavailable here, use the link above.";
}
function openPlayer(row) {
  if (window.inMatch || el("streams").classList.contains("hidden")) return;
  const urls = destinations(row,location.hostname);
  if (!urls) return;
  stop();
  selected = {...row,urls};
  el("now78").textContent = row.label;
  el("source78").href = urls.link;
  el("source78").textContent = "Open on "+names[row.platform]+" ↗";
  el("player78").hidden=false;
  resize();
  el("close78").focus({preventScroll:true});
  el("player78").scrollIntoView({block:"start"});
}
el("close78").onclick = stop;
window.addEventListener("resize",resize);
window.addEventListener("pagehide",stop);
window.addEventListener("liveStart",stop);
el("playLink78").onclick = () => {
  const row = parseLink(el("streamUrl78").value);
  el("urlNotice78").textContent = row ? "" : unavailable;
  if (row) openPlayer({...row,label:names[row.platform]+" · "+row.channel});
};
async function directory(method="GET",row) {
  const headers = {apikey:publishable};
  let url = endpoint, body;
  if (method==="GET") url+="?select=slot,platform,channel,label&order=slot.asc";
  else {
    const token = await access();
    if (!token || el("adminPanel").hidden) throw Error();
    headers.Authorization="Bearer "+token;
    headers.Prefer="return=representation";
    if (method==="POST") {
      headers["Content-Type"]="application/json";
      body = JSON.stringify(row);
    } else url+="?"+new URLSearchParams({slot:"eq."+row.slot,platform:"eq."+row.platform,channel:"eq."+row.channel});
  }
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),10000);
  try {
    const response = await fetch(url,{method,body,headers,cache:"no-store",redirect:"error",signal:controller.signal});
    if (!response.ok) throw Error();
    const result=await response.json();
    if (!Array.isArray(result) || (method!=="GET" && result.length!==1)) throw Error();
    return result.filter(row=>destinations(row,location.hostname));
  } finally { clearTimeout(timer); }
}
function list(rows) {
  const root=el("streamList78");
  root.replaceChildren();
  for (const row of rows) {
    const b=add(root,"button","");
    b.dataset.platform=row.platform;
    add(b,"small",names[row.platform]+(["kick","twitch"].includes(row.platform)?" · Channel":" · Video"));
    add(b,"strong",row.label);
    b.onclick=()=>openPlayer(row);
  }
}
async function browse() {
  const seq=++revision;
  el("streamInfo78").textContent="Loading featured creators…";
  try {
    const rows=await directory();
    if (seq!==revision) return;
    list(rows);
    el("streamInfo78").textContent=rows.length?"":"No featured channels right now.";
  } catch {
    if(seq!==revision) return;
    el("streamInfo78").textContent="Could not load featured streams. ";
    add(el("streamInfo78"),"button","Retry").onclick=browse;
  }
}
function manage() {
  const root=el("adminList78");
  root.replaceChildren();
  for(const row of inventory) {
    const line=add(root,"div","");
    add(line,"span",names[row.platform]+" · "+row.label);
    add(line,"button","Remove").onclick=()=>change("DELETE",row);
  }
}
const notice = el("adminMessage78");
let saving = false;
async function change(method,row) {
  if(saving || el("adminPanel").hidden) return;
  saving=true;
  el("addChannel78").disabled=true;
  notice.textContent = "Checking featured list…";
  try {
    if (method!=="GET") await directory(method,row);
    inventory = await directory();
    manage();
    if (method==="POST") el("channelLabel78").value=el("channelUrl78").value="";
    notice.textContent = method==="GET"?"":"Watch list updated.";
  } catch {notice.textContent="Could not confirm changes. Reopen the list and check for duplicate links.";}
  finally {saving=false;el("addChannel78").disabled=false;}
}
el("manage78").ontoggle=()=>{if(el("manage78").open) change("GET");};
el("addChannel78").onclick=()=>{
  const row=parseLink(el("channelUrl78").value);
  const label=el("channelLabel78").value.trim();
  if (!row) {notice.textContent=unavailable;return;}
  if (label.length<2 || /[<>]/.test(label)) {notice.textContent="Enter a display name without angle brackets.";return;}
  const slot=Array.from({length:24},(_,i)=>i+1).find(i=>!inventory.some(item=>item.slot===i));
  if (!slot) {notice.textContent="Remove a channel before adding a new one."; return;}
  change("POST",{...row,label,slot});
};
window.addEventListener("visit",({detail})=>{
  revision++;
  stop();
  if(detail==="streams") browse();
});
window.addEventListener("identityChanged",()=>{
  el("manage78").open=false;
  el("channelLabel78").value=el("channelUrl78").value=el("streamUrl78").value="";
  stop();
});
