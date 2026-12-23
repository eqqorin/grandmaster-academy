import {markup} from "./staff-view.js?v=216";
import {dashboard} from "./admin116.js?v=216";
import {discord} from "./discord-admin.js?v=216";
import {applications} from "./staff-applications.js?v=216";
import {inboxView} from "./staff-inbox.js?v=216";
import {fairView} from "./staff-fair.js?v=216";
import {votes} from "./staff-votes.js?v=216";
import {dialogsView} from "./staff-dialog.js?v=216";
export {summary} from "./staff-summary.js?v=216";

// These modules have no mounting side effects. The account gate owns this lifetime.
export function mount(signal,refresh){
  const template=document.createElement("template");
  template.innerHTML=markup;
  const [panel,fair,dialog]=template.content.children;
  const shortcut=document.createElement("button");
  shortcut.type="button";
  shortcut.textContent="Open dashboard";
  shortcut.dataset.jump202="adminPanel";
  shortcut.onclick=()=>{
    if(window.inMatch||signal.aborted)return;
    panel.open=true;
    panel.querySelector("summary").focus({preventScroll:true});
    panel.scrollIntoView({block:"start"});
  };
  signal.addEventListener("abort",()=>{
    panel.hidden=true;
    panel.open=false;
    for(const node of [shortcut,panel,fair,dialog])node.remove();
    window.dispatchEvent(new Event("staffRemoved"));
  },{once:true});
  document.getElementById("staffSlot").before(panel);
  document.body.append(fair,dialog);
  document.querySelector("#sync .shortcuts202").append(shortcut);
  document.getElementById("adminRefresh").onclick=refresh;
  discord(signal);
  applications(signal);
  inboxView(signal);
  fairView(signal);
  votes();
  dialogsView(signal);
  dashboard(signal);
  panel.hidden=false;
  window.dispatchEvent(new Event("staffMounted"));
}
