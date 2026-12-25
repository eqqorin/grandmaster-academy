// Signed-in accounts require verification. Local guest practice never sets an identity.
const el=id=>document.getElementById(id);
const key="gm-destination81";
let ready=false;
export function loginRoute(remember=false,here=location.search+location.hash) {
  const safe=s=>/^(?:\?(?:go|play|puzzle|study|rescue|daily|lesson|friend|player|exhibition|pick)=|#(?:play|study|rescue|lesson|player)=)/.test(s) &&
    s.length<2500 && !/access_token|refresh_token|code=|error=/.test(s);
  let target="";
  try {
    if(remember && safe(here))sessionStorage.setItem(key,here);
    else if(remember && document.body.classList.contains("visit86"))sessionStorage.removeItem(key);
    target=sessionStorage.getItem(key)||"";
    if(!remember)sessionStorage.removeItem(key);
  }catch{}
  return location.pathname+(safe(target)?target:safe(here)?here:"");
}
export function lockScreen(){
  document.body.classList.add("locked81");
  el("welcome81")?.close();
  window.academyViews?.dispose();
  const retry=el("retry81");
  if(retry)retry.hidden=true;
}
export async function verifyProfile(api,clear,onPlan) {
  const member=await api("/rest/v1/rpc/academy_membership",{});
  if(member?.verified!==true)throw Error("Please confirm your email.");
  if(member.handle)return;
  const setup=await fragment("setup220.html");
  document.body.append(setup);
  window.dispatchEvent(new Event("profileSetup"));
  const modal=el("welcome81"), form=el("profile81"), name=el("name81"), notice=el("setupStatus81");
  const save=form.querySelector('[type="submit"]');
  modal.oncancel=e=>e.preventDefault();
  if(member.reserved)name.value=member.reserved;
  const leave=el("later81");
  return new Promise(resolve=>{
    const finish=created=>{
      form.onsubmit=leave.onclick=null;
      modal.close();
      modal.remove();
      resolve(created);
    };
    leave.onclick=async()=>{
      if(save.disabled)return;
      leave.disabled=save.disabled=true;
      try{await api("/auth/v1/logout?scope=local",{});}catch{/* Still clear this device. */}
      finally{clear();finish(false);}
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      if(save.disabled||!form.reportValidity()||!form.elements.age13.checked)return;
      const rating=Number(form.elements.skill.value);
      const handle=name.value.trim();
      if(![400,800,1200,1600].includes(rating))return;
      if(/^guest/i.test(handle)){notice.textContent="Choose a name that doesn’t start with Guest.";name.focus();return;}
      save.disabled=leave.disabled=true;
      notice.textContent="Creating your player profile…";
      try{
        let created=false, uncertain=false;
        try{
          created=await api("/rest/v1/rpc/academy_first_profile",{
            player_name:handle,starting_rating:rating,age_13_plus:form.elements.age13.checked
          });
        }catch(error){
          if(error.expired)throw error;
          uncertain=true;
        }
        // Never replay a write after a timeout. Check the authenticated
        // membership, including when another tab finished setup first.
        if(created!==true){
          const current=await api("/rest/v1/rpc/academy_membership",{});
          if(current?.verified!==true||!current.handle){
            if(uncertain||current?.verified!==true||created!==false)throw Error();
            notice.textContent="This name is unavailable. Try another username.";
            name.focus();
            return;
          }
        }
        if(created===true)try{
          const prefix="gm84:"+window.academyLocalProfile+":";
          localStorage.setItem(prefix+"intro","true");
          localStorage.setItem(prefix+"rating",String(rating));
        }catch{}
        onPlan?.({rating,goal:form.elements.goal240?.value||({400:"basics",800:"tactics",1200:"openings",1600:"strategy"})[rating]});
        finish(true);
      }catch(error){
        if(error.expired){clear();finish(false);return;}
        notice.textContent="We couldn’t confirm your profile. Check your connection and try again. Your choices are still here.";
      }finally{save.disabled=leave.disabled=false;}
    };
    modal.showModal();
  });
}
// Parse only trusted, same-origin static templates. Never attach the complete
// dashboard to the page, even for a single frame during initialization.
export async function fragment(path){
  const response=await fetch(path,{mode:"same-origin"});
  if(!response.ok)throw Error("Could not load this view.");
  const source=document.createElement("template");
  source.innerHTML=await response.text();
  return document.importNode(source.content.querySelector("template").content,true);
}
export async function prepareViews(auth,firstVisit=false){
  const shell=await fragment("member220.html");
  const main=shell.querySelector("main");
  const account=auth.getElementById("account");
  const status=el("checking220");
  const parked=document.createDocumentFragment();
  const routes=new Map();
  for(const section of main.querySelectorAll(":scope > section")){
    routes.set(section.id,section);
    parked.append(section);
  }
  routes.set("account",account);
  const sync=main.querySelector("#sync");
  auth.getElementById("cloud").append(sync);
  let current, disposed=false;
  // Retain bound controls outside the document. Only these member dialogs
  // opt in. Native prototypes and selectors are never changed.
  const registered=new WeakSet();
  function registerDialog(dialog,canOpen=()=>true){
    if(registered.has(dialog)){
      if(!dialog.open)parked.append(dialog);
      return;
    }
    registered.add(dialog);
    const show=dialog.showModal.bind(dialog);
    dialog.showModal=()=>{
      if(disposed||!canOpen())return;
      if(!dialog.isConnected)document.body.append(dialog);
      show();
    };
    const detach=()=>{if(!dialog.open && dialog.parentNode)parked.append(dialog);};
    dialog.addEventListener("close",detach);
    detach();
  }
  shell.querySelectorAll("dialog").forEach(dialog=>registerDialog(dialog));
  // Feature modules also create reusable dialogs during initialization.
  const dialogs=new MutationObserver(records=>{
    for(const record of records)for(const node of record.addedNodes)
      if(node instanceof HTMLDialogElement && !node.open && node.parentNode===document.body)
        registerDialog(node);
  });
  // Keep the route heading outside feature-owned containers that re-render
  // their children during a game or when asynchronous results arrive.
  const titles={
    home:"Play online",online:"Play online",watch:"Live games",players:"Players",
    library:"Opening Academy",train:"Opening training",review:"Daily reviews",
    arena:"Practice Arena",course:"Study plan and progress backup",catalog:"Opening catalog",catalogtrain:"Opening drills",
    account:"My account",settings:"Settings",coach:"My coach",book:"My repertoire",
    paths:"Academy Climb courses",rush:"Tactics Trial",lab:"Puzzle Lab",gameReview:"Game review",
    journal84:"My games",study:"Study library",progress:"Progress",support:"Support",
    road:"Road to 1000",creator:"Creator Academy",guessElo:"Rating Reveal",dailyThree:"Your Daily Three",
    double97:"Double Take",second97:"Second chance",importGame:"Import PGN",analysisBoard:"Analysis board",
    explorer:"Opening explorer",editor:"Board editor",scanner:"Scan a board",chessClock:"Chess clock",
    endings:"Endgame tablebase",retryGames:"Review mistakes",circle:"Friends",activity66:"Streaks and missions",
    vision:"Vision training",variants:"Chess variants",career:"Career"
  };
  const heading=document.createElement("h1");
  heading.className="routeTitle227";
  function mount(id){
    const next=routes.get(id);
    if(disposed||!next)return false;
    if(current!==next){
      if(current){
        current.classList.add("hidden");
        parked.append(current);
      }
      heading.remove();
      const title=titles[id] || next.querySelector("h2")?.textContent || "GM Academy";
      if(!next.querySelector("h1")){
        heading.textContent=title;
        main.append(heading);
      }
      document.title=title+" | GM Academy";
      main.append(next);
      next.classList.remove("hidden");
      current=next;
    }
    return true;
  }
  // Existing features bind controls across routes and update inactive games.
  // Keep their lookups explicit and leave native document selectors untouched.
  window.academyViews={
    getElementById:id=>el(id)??parked.getElementById(id),
    querySelector:selector=>document.querySelector(selector)??parked.querySelector(selector),
    querySelectorAll:selector=>[...document.querySelectorAll(selector),...parked.querySelectorAll(selector)],
    mount, parked, firstVisit, registerDialog,
    get current(){return current?.id;},
    start(){
      account.querySelector("#cloud").before(...status.children);
      parked.append(account);
      dialogs.observe(document.body,{childList:true});
      status.replaceWith(shell);
      const query=new URLSearchParams(location.search);
      const destination=!location.hash && query.size===1 && query.get("go");
      mount(location.search==="?account=1"?"account":routes.has(destination)?destination:"home");
    },
    dispose(){
      disposed=true;
      dialogs.disconnect();
      main.remove();
      document.querySelectorAll("dialog[open]").forEach(dialog=>dialog.close());
    }
  };
}
let launched, prepared;
function prepareAcademy(){
  if(prepared)return prepared;
  prepared=[...el("app81").content.querySelectorAll("script")];
  return prepared;
}
function preload(files){
  const links=document.createDocumentFragment();
  for(const source of files){
    const link=document.createElement("link");
    link.rel=source.type==="module"?"modulepreload":"preload";
    link.as="script";
    link.href=source.src;
    links.append(link);
  }
  document.head.append(links);
}
export function startAcademy(){
  return launched??=launch();
}
async function launch(){
  const search=new URLSearchParams(location.search);
  if(search.has("puzzle")){
    const id=search.get("puzzle");
    location.replace("./puzzle/"+(/^[\w-]{1,50}$/.test(id)?"?id="+encodeURIComponent(id):""));
    return;
  }
  window.academyViews.start();
  const files=prepareAcademy();
  // Direct return to an online game must not wait for courses, studies or reports.
  // Only the verified member route can enter this path. Keep one copy of each script.
  const owner=window.academyLocalProfile;
  const direct=owner && owner!=="guest" && !location.hash && search.size===1 &&
    search.get("go")==="online" && window.academyViews.current==="online";
  const essential=direct ? files.filter(source=>
    /\/(home208|fit203|mate|cinematic|openings|online)\.js$/.test(new URL(source.getAttribute("src"),document.baseURI).pathname)) : [];
  const early=essential.length===6;
  const later=early ? files.filter(source=>!essential.includes(source)) : files;
  async function loadScripts(batch){
    preload(batch);
    for(const source of batch){
    await new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.onload=resolve;
      script.onerror=()=>reject(Error("Could not load the Academy."));
      if(source.type)script.type=source.type;
      script.src=source.src;
      document.head.append(script);
    });
    }
  }
  if(early){
    await loadScripts(essential);
    const stillOnline=()=>owner===window.academyLocalProfile &&
      window.academyViews.current==="online" && el("online")?.isConnected;
    if(stillOnline()){
      const reveal=()=>queueMicrotask(()=>{
        if(!ready && stillOnline() && window.inMatch && !el("match")?.hidden &&
           el("liveBoard")?.querySelector("[data-square]")){
          document.body.classList.remove("locked81");
          const panel=el("startup234");
          if(panel)panel.hidden=true;
          window.dispatchEvent(new Event("resize"));
        }
      });
      window.addEventListener("liveStart",reveal,{once:true});
      window.addEventListener("academyReady",()=>window.removeEventListener("liveStart",reveal),{once:true});
      window.dispatchEvent(new CustomEvent("visit",{detail:"online"}));
    }
  }
  await loadScripts(later);
  document.body.classList.remove("locked81");
  ready=true;
  window.dispatchEvent(new Event("academyReady"));
  let learning265=null;
  try{
    const prior=JSON.parse(sessionStorage.getItem("learning265")||"null");
    if(prior?.until>Date.now())learning265=prior.name;
    sessionStorage.removeItem("learning265");
  }catch{}
  if(!location.hash&&search.size===1&&search.has("learning"))learning265=search.get("learning");
  let reviewIntent=false;
  try{
    reviewIntent=Number(sessionStorage.getItem("reviewIntent264"))>Date.now();
    if(window.academyLocalProfile&&window.academyLocalProfile!=="guest")sessionStorage.removeItem("reviewIntent264");
  }catch{}
  if(reviewIntent&&!window.inMatch&&window.academyLocalProfile&&window.academyLocalProfile!=="guest"&&
     !["go","play","friend","puzzle","daily","study","lesson","error","race","rescue","exhibition"].some(k=>search.has(k))&&
     !document.querySelector('dialog[open]')&&document.querySelector('#home:not(.hidden),#account:not(.hidden)')){
    page("importGame");
    if(search.get("next")==="gameReview")history.replaceState(null,"",location.pathname);
  }else if(["coach","due","weekly","family","league","emails"].includes(learning265)&&
      !window.inMatch&&window.academyLocalProfile&&window.academyLocalProfile!=="guest"&&
      ![...search.keys()].some(k=>!["account","learning"].includes(k))&&!location.hash&&!document.querySelector("dialog[open]")){
    history.replaceState(null,"",location.pathname);
    window.dispatchEvent(new CustomEvent("studyLink265",{detail:learning265}));
  }else if(search.has("account"))page("account");
  window.dispatchEvent(new Event("resize"));
}
window.addEventListener("pageshow",event=>{if(event.persisted&&ready)location.reload();});
