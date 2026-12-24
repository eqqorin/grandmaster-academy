import {project,publishable} from '../config.js?v=warm1';
const notice=document.getElementById('notice'),button=document.getElementById('stop');
const ticket=location.hash.slice(1);
history.replaceState(null,'',location.pathname);
if(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(ticket)){
 button.hidden=false;
 button.onclick=async()=>{
  if(button.disabled)return;
  button.disabled=true;
  try{
   const response=await fetch(project+'/rest/v1/rpc/academy_unsubscribe265',{
    method:'POST',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(12000),headers:{apikey:publishable,'Content-Type':'application/json'},body:JSON.stringify({ticket})
   });
   if(!response.ok||(await response.json())!==true)throw Error();
   notice.textContent='Request processed. All study emails for this subscription are off. If you signed up again, use the latest email or check your preferences.';
   button.hidden=true;
  }catch{notice.textContent='We could not confirm the change. Reconnect and try again or contact Eqqorin@gmail.com.';button.disabled=false}
 };
}else notice.textContent='Open the unsubscribe link in your latest study email, or sign in to manage your topics.';
