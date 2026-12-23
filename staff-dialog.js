import {mountBeta115} from "./beta115.js?v=123";
import {mountAnalytics115} from "./staff-analytics.js?v=216";
import {signedIn} from "./account.js?v=123";
export function dialogsView(signal){
  const el=id=>document.getElementById(id);
  const admin=el("admin115");
  const dialogs=[admin];
  const headings={beta:"Beta dashboard",analytics:"Player analytics"};
  const renderers={beta:mountBeta115,analytics:mountAnalytics115};
  const adminTabs={beta:"Beta testing",analytics:"Analytics"};
  function add(parent,tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!=null)node.textContent=text;
    if(tag==="button")node.type="button";
    parent.append(node);
    return node;
  }
  function dialogHeading(dlg,closeLabel){
    const top=add(dlg,"div","heading115");
    const line=add(top,"div","titleLine115");
    const heading=add(line,"h2");
    heading.id=dlg.getAttribute("aria-labelledby");
    const close=add(line,"button","close115","×");
    close.setAttribute("aria-label",closeLabel);
    close.onclick=()=>dlg.close();
    return top;
  }
  function open(tab){
    if(signal.aborted||!signedIn()||window.inMatch||!Object.hasOwn(renderers,tab))return;
    const dlg=admin;
    let top=dlg.querySelector(".heading115");
    if(!top){
      top=dialogHeading(dlg,"Close admin dashboard");
      const tabs=add(top,"div","tabs115");
      tabs.setAttribute("role","group");
      tabs.setAttribute("aria-label","Admin tools");
      for(const [id,label] of Object.entries(adminTabs)){
        const b=add(tabs,"button","",label);
        b.dataset.tab=id;
        b.onclick=()=>{if(b.getAttribute("aria-pressed")!=="true")open(id);};
      }
    }
    top.querySelector("h2").textContent=headings[tab];
    for(const b of top.querySelectorAll("[data-tab]"))b.setAttribute("aria-pressed",String(b.dataset.tab===tab));
    dlg.querySelector(".content115")?.remove();
    const root=add(dlg,"div","content115");
    if(!dlg.open)dlg.showModal();
    dlg.scrollTop=0;
    Promise.resolve().then(()=>renderers[tab](root))
    .catch(()=>{
      if(!root.isConnected)return;
      root.textContent="Couldn’t load this page. ";
      add(root,"button","","Retry").onclick=()=>open(tab);
    });
  }
  for(const dlg of dialogs){
    dlg.addEventListener("close",()=>{if(!dlg.open)dlg.replaceChildren();});
    dlg.addEventListener("click",e=>{
      if(e.target!==dlg)return;
      const r=dlg.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();
    });
  }
  function closeDialogs(){
    for(const dlg of dialogs){if(dlg.open)dlg.close();dlg.replaceChildren();}
  }
  window.addEventListener("betaReview115",()=>{
    if(!admin.open||el("adminPanel").hidden)return;
    admin.close();
    const applications=el("betaAdmin100");
    if(applications){
      applications.tabIndex=-1;
      applications.focus({preventScroll:true});
      applications.scrollIntoView({block:"start"});
    }
  },{signal});
  signal.addEventListener("abort",closeDialogs);
  for(const b of el("adminPanel").querySelectorAll("[data-open115]"))b.onclick=()=>open(b.dataset.open115);
}
