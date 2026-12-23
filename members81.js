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
  el("welcome81").close();
  el("retry81").hidden=true;
}
export async function verifyProfile(api,clear) {
  const member=await api("/rest/v1/rpc/academy_membership",{});
  if(member?.verified!==true)throw Error("Please confirm your email.");
  if(member.handle)return;
  const modal=el("welcome81"), form=el("profile81"), name=el("name81"), notice=el("setupStatus81");
  const save=form.querySelector('[type="submit"]');
  modal.oncancel=e=>e.preventDefault();
  if(member.reserved)name.value=member.reserved;
  const leave=el("later81");
  return new Promise(resolve=>{
    const finish=created=>{
      form.onsubmit=leave.onclick=null;
      modal.close();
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
        finish(true);
      }catch(error){
        if(error.expired){clear();finish(false);return;}
        notice.textContent="We couldn’t confirm your profile. Check your connection and try again. Your choices are still here.";
      }finally{save.disabled=leave.disabled=false;}
    };
    modal.showModal();
  });
}
// Overlap fetching public scripts with account checks. The modules only
// execute after membership and the saved position have been verified.
let launched, prepared;
function prepareAcademy(){
  if(prepared)return prepared;
  prepared=[...el("app81").content.querySelectorAll("script")];
  const links=document.createDocumentFragment();
  for(const source of prepared){
    const link=document.createElement("link");
    link.rel=source.type==="module"?"modulepreload":"preload";
    link.as="script";
    link.href=source.src;
    links.append(link);
  }
  document.head.append(links);
  return prepared;
}
if(window.academyLocalProfile && window.academyLocalProfile!=="guest" &&
   !new URLSearchParams(location.search).has("puzzle") && !navigator.connection?.saveData)
  prepareAcademy();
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
  const files=prepareAcademy();
  for(const source of files){
    await new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.onload=resolve;
      script.onerror=()=>reject(Error("Could not load the Academy."));
      if(source.type)script.type=source.type;
      script.src=source.src;
      document.head.append(script);
    });
  }
  document.body.classList.remove("locked81");
  ready=true;
  window.dispatchEvent(new Event("academyReady"));
  if(search.has("account"))page("account");
  window.dispatchEvent(new Event("resize"));
}
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{});
window.addEventListener("pageshow",event=>{if(event.persisted&&ready)location.reload();});
