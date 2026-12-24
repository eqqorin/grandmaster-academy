import {project,publishable} from "../config.js?v=warm1";
const page=new URL("../",location.href);
page.searchParams.set("puzzle",new URLSearchParams(location.search).get("id")||"");
async function member(){
  const session=JSON.parse(sessionStorage.getItem("gm-auth-tab-v1")||"null");
  if(!session?.access_token || session.expires_at<Date.now()/1000+90)return false;
  const r=await fetch(project+"/rest/v1/rpc/academy_membership",{
    method:"POST",headers:{apikey:publishable,Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},
    body:"{}",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)
  });
  if(!r.ok)return false;
  const user=await r.json();
  return user?.verified===true&&user.handle;
}
// Only the explicit local profile may use the offline practice branch.
const guest=window.academyLocalProfile==="guest";
if(guest || await member().catch(()=>false)){
  await import("./puzzle.js?v=185");
  if(!guest)document.body.classList.add("member94");
  document.body.hidden=false;
  window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
}else location.replace(page);
