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
  return user?.verified&&user.handle;
}
if(window.academyLocalProfile==="guest"||await member().catch(()=>false)){
  await import("./puzzle.js?v=123");
  document.body.classList.toggle("member94", window.academyLocalProfile!=="guest");
  document.body.hidden=false;
  window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
}else location.replace(new URLSearchParams(location.search).get("playtest")==="1" ? "../?account=1" : page);
