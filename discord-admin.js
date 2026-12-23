import { access } from "./account.js?v=220";
import { project, publishable } from "./config.js?v=warm1";

export function bindDiscord(){
const admin = (globalThis.academyViews ?? document).getElementById("adminPanel");
if (admin) {
  const panel = document.createElement("section");
  panel.className = "panel";
  panel.hidden = true;
  panel.innerHTML = `<h3>Discord updates</h3>
  <p>Post an official update to your connected Grandmaster Academy Discord channels. Daily Challenge reminders are scheduled automatically.</p>
  <label for="discord-channel">Channel</label><select id="discord-channel" disabled></select>
  <label for="discord-title">Title</label><input id="discord-title" maxlength="180" placeholder="Tournament registration opens" autocomplete="off">
  <label for="discord-message">Message</label><textarea id="discord-message" maxlength="3000" rows="5" placeholder="Enter the announcement details…"></textarea>
  <div><button type="button" id="discord-send" disabled>Post to Discord</button> <button type="button" id="discord-refresh">Refresh channels</button></div>
  <p id="discord-status" role="status" aria-live="polite"></p>`;
  admin.append(panel);
  const el = id => panel.querySelector("#" + id);
  const channel=el("discord-channel"), title=el("discord-title"), message=el("discord-message"), send=el("discord-send"), status=el("discord-status");
  const labels={announcements:"#announcements",tournaments:"#tournaments",challenges:"#puzzle-challenges",puzzles:"#daily-puzzles",leaderboards:"#leaderboards",achievements:"#achievements"};
  let ticket=0, loading=false, sending=false;
  function controls(){ channel.disabled=loading||sending||!channel.options.length; send.disabled=channel.disabled; }
  async function call(body){
    const token=await access();
    if(!token)throw new Error("Sign in as an Academy administrator.");
    const r=await fetch(project+"/functions/v1/academy-discord",{method:"POST",headers:{apikey:publishable,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
    const data=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(data.error||"Announcement service unavailable.");
    return data;
  }
  async function refresh(){
    if(admin.hidden||!admin.open||loading||sending)return;
    const n=++ticket; panel.hidden=false;loading=true;controls();status.textContent="Checking connected channels…";
    try{
      const result=await call({action:"status"});
      if(n!==ticket)return;
      const old=channel.value;
      channel.replaceChildren();
      for(const c of result.channels||[]){
        if(!Object.hasOwn(labels,c))continue;
        const option=document.createElement("option");
        option.value=c;option.textContent=labels[c];channel.append(option);
      }
      if([...channel.options].some(o=>o.value===old))channel.value=old;
      status.textContent=channel.options.length?"Ready to post.":"No Discord channels have been connected.";
    }catch(e){if(n===ticket){channel.replaceChildren();status.textContent=e.message;}}
    finally{if(n===ticket){loading=false;controls();}}
  }
  send.addEventListener("click",async()=>{
    if(sending||loading||!channel.value||admin.hidden)return;
    const heading=title.value.trim(),text=message.value.trim();
    if(!heading||!text){status.textContent="Enter both a title and a message.";return;}
    if(!window.confirm("Post this official announcement to "+labels[channel.value]+"?"))return;
    const n=++ticket;sending=true;controls();status.textContent="Posting…";
    try{
      const result=await call({action:"announce",category:channel.value,title:heading,message:text});
      if(n!==ticket)return;
      if(!result.sent)throw new Error("Delivery was not confirmed.");
      status.textContent="Posted to "+labels[channel.value]+".";
      title.value="";message.value="";
    }catch(e){if(n===ticket)status.textContent=e.message+" Check Discord before retrying.";}
    finally{if(n===ticket){sending=false;controls();}}
  });
  el("discord-refresh").addEventListener("click",refresh);
  admin.addEventListener("toggle",()=>{if(admin.open)refresh();});
  const observer=new MutationObserver(()=>{if(admin.hidden){ticket++;panel.hidden=true;loading=false;sending=false;channel.replaceChildren();title.value="";message.value="";status.textContent="";controls();}else if(admin.open)refresh();});
  observer.observe(admin,{attributes:true,attributeFilter:["hidden"]});
  window.addEventListener("identityChanged",()=>{ticket++;panel.hidden=true;loading=false;sending=false;channel.replaceChildren();title.value="";message.value="";status.textContent="";controls();});
  if(!admin.hidden&&admin.open)refresh();
}

}
