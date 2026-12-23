import {rpc} from "./gallery.js?v=123";
import {signedIn} from "./account.js?v=123";
import {createFairReports} from "./fair-report186.js";

const call=(op,payload={})=>rpc("academy_fair126",{op,payload});
function add(root,tag,text,cls){
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text!=null)n.textContent=text;
  if(tag==="button")n.type="button";
  root.append(n);
  return n;
}
function button(root,text,fn,cls){
  const control=add(root,"button",text,cls);
  control.onclick=fn;
  return control;
}

// The server derives both seats from this game and the current session.
// No free text, displayed handle, engine score or side is accepted.
const reported=createFairReports();
function reportState(control,id){
  const state=reported.state(id);
  control.disabled=state==="pending"||state==="sent";
  control.textContent=state==="pending"?"Sending report…":state==="sent"?"Report sent":
    state==="failed"?"Report unavailable · Retry":"Report for fair play";
  control.setAttribute("aria-busy",String(state==="pending"));
}
function updateReportControls(id){
  for(const control of document.querySelectorAll("[data-fair126]"))
    if(control.dataset.fair126===id)reportState(control,id);
}
window.addEventListener("completed68",({detail:{game,actions}})=>{
  if(!signedIn()||!game.rated||!game.moves?.length||!["1-0","0-1","1/2-1/2"].includes(game.result))return;
  if(actions.querySelector("[data-fair126]"))return;
  const id=game.id, owner=window.academyLocalProfile;
  const control=button(actions,"Report for fair play",async()=>{
    if(owner!==window.academyLocalProfile||!signedIn()||window.inMatch||
      ["sent","pending"].includes(reported.state(id))||
       !confirm("Send this rated game for private fair-play review? An admin can see the game and move times. No automatic penalty will apply."))return;
    const ticket=reported.start(id);
    if(!ticket)return;
    updateReportControls(id);
    let saved=false;
    try{
      const result=await call("report",{id});
      saved=result?.ok===true;
    }catch{}
    if(owner!==window.academyLocalProfile||!signedIn())return;
    if(reported.finish(ticket,saved))updateReportControls(id);
  });
  control.dataset.fair126=id;
  reportState(control,id);
});

window.addEventListener("identityChanged",()=>reported.reset());
