import { signedIn } from "./account.js?v=123";
import { rpc } from "./gallery.js?v=123";

const el=id=>document.getElementById(id);
const panel=el("push118"),admin=el("adminPanel");
const owner=window.academyLocalProfile;
const marker="gm-push-device118";
const service=navigator.serviceWorker;
const ask=(op,payload)=>rpc("academy_push118",{op,payload});
const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
const groups=[
  ["Games",[
    ["search","Players looking for a game"],["challenge","Direct challenges"],
    ["match","Opponent found"],["turn","Your turn in a daily game"]
  ]],
  ["Friends & messages",[
    ["dm","Private messages"],["friend","Friend activity"],["support","Support replies"]
  ]],
  ["Academy",[
    ["founder","Founder’s Challenge"],
    ["chest","Reward chest ready"],["streak","Streak reminders"],
    ["overtaken","Leaderboard changes"],["report","Weekly report"],
    ["announcement","Academy announcements"]
  ]],
  ["Admin only",[
    ["registration","New registrations"],["application","Beta applications"],
    ["test","Completed tests"],["ticket","Support tickets and reports"]
  ]]
];
const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const standalone=!!navigator.standalone||matchMedia("(display-mode: standalone)").matches;
const install=ios&&!standalone;
const supported=!!(window.isSecureContext&&service&&window.Notification&&window.PushManager&&!install);
const timeout=(task,ms)=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error("timeout")),ms);
  Promise.resolve(task).then(resolve,reject).finally(()=>clearTimeout(timer));
});
let reg,sub,leaving=false,logoutTask,revision=0,posting=false,writing=false,lastAttempt;
const active=()=>!leaving&&signedIn()&&owner&&owner!=="guest"&&owner===window.academyLocalProfile;
function binding(){
  try{return JSON.parse(localStorage.getItem(marker)||"null")}catch{return null}
}
function sync(device=null,isAdmin=false,topics=[]){
  // No endpoint, keys, credentials or message text are persisted by this client.
  const message={type:"push118",device,topics,owner:device?owner:null,admin:!!device&&isAdmin===true};
  if(device){
    if(!active()||binding()&&binding().owner!==owner)throw Error("profile");
    localStorage.setItem(marker,JSON.stringify({owner,device}));
  }
  else try{localStorage.removeItem(marker)}catch{}
  const worker=reg?.active||service?.controller;
  if(device&&!worker)throw Error("worker");
  worker?.postMessage(message);
}
async function registration(){
  if(!supported)return;
  const current=await timeout(service.getRegistration(),3000);
  reg=current?.active?current:await timeout(service.ready,4500);
  if(!reg?.active||!reg.pushManager)throw Error("worker");
  return reg;
}
async function unsubscribe(item){
  if(!item)return true;
  try{
    if(await item.unsubscribe())return true;
    return (await reg?.pushManager.getSubscription())?.endpoint!==item.endpoint;
  }catch{return false}
}
function hide(){
  revision++;
  if(panel.open)panel.close();
  panel.replaceChildren();
}
function shutdown(notify=true){
  if(logoutTask)return logoutTask;
  leaving=true;
  lastAttempt=null;
  hide();
  const saved=binding();
  // A stale tab must never unsubscribe the next account on a shared device.
  if(saved&&saved.owner!==owner)return Promise.resolve();
  try{sync()}catch{}
  logoutTask=timeout((async()=>{
    if(!saved&&!sub)return;
    const item=sub||await (await registration())?.pushManager.getSubscription();
    if(!item||binding()?.device)return;
    await Promise.allSettled([unsubscribe(item),notify&&ask("disable",{endpoint:item.endpoint})]);
  })(),1800).catch(()=>{});
  return logoutTask;
}
window.academyPushLogout118=shutdown;
window.addEventListener("identityChanged",()=>shutdown(false));
window.addEventListener("storage",e=>{
  if(e.key!==marker&&e.key!==null)return;
  const device=binding();
  if(device?.owner!==owner){
    if(device)leaving=true;
    sub=null;
    hide();
  }
});
for(const name of ["visit","liveStart","pagehide"])window.addEventListener(name,hide);
new MutationObserver(()=>{if(admin.hidden&&posting)hide()})
  .observe(admin,{attributes:true,attributeFilter:["hidden"]});
panel.addEventListener("close",()=>{if(!panel.open){revision++;panel.replaceChildren()}});
function valid(answer){
  return !!answer&&!answer.error&&typeof answer.admin==="boolean"&&
    (answer.device===null||!!answer.device?.id&&Array.isArray(answer.device.topics));
}
async function inspect(ticket){
  await registration();
  const item=await reg.pushManager.getSubscription();
  if(ticket!==revision||!active())return;
  sub=item;
  const data=await ask("settings",{endpoint:item?.endpoint||""});
  if(ticket!==revision||!active())return;
  if(!valid(data))throw Error("settings");
  if(item&&data.device&&Notification.permission==="granted"){
    sync(data.device.id,data.admin,data.device.topics);
  }else{
    if(binding()||item)sync();
    if(item){
      if(!await unsubscribe(item))throw Error("old device");
      sub=null;
    }
    data.device=null;
  }
  return data;
}
async function recover(){
  if(!active()||panel.open||writing)return;
  const saved=binding();
  if(!saved)return;
  const ticket=++revision;
  try{
    if(saved.owner!==owner){
      sync();
      const r=await registration();
      const old=await r?.pushManager.getSubscription();
      if(ticket===revision&&active()&&!binding())await unsubscribe(old);
      return;
    }
    if(!supported||Notification.permission!=="granted"){sync();return}
    await inspect(ticket);
  }catch{/* A transient outage should not cancel an existing, verified opt-in. */}
}
window.addEventListener("academyReady",recover,{once:true});
service?.addEventListener?.("controllerchange",recover);
function add(root,tag,text="",cls=""){
  const n=document.createElement(tag);
  n.textContent=text;
  if(cls)n.className=cls;
  if(tag==="button")n.type="button";
  root.append(n);
  return n;
}
function button(root,text,run,cls=""){
  const b=add(root,"button",text,cls);b.onclick=run;return b;
}
function caption(root,text=""){
  return add(root,"p",text,"note118");
}
function status(root,text=""){
  const p=add(root,"p",text,"status118");
  p.setAttribute("role","status");
  return p;
}
function fallback(root){
  const box=add(root,"div","","fallback118");
  const found=el("found85");
  caption(box,"In-app match alerts are "+(found.checked?"on":"off")+". You can use them while the app is open.");
  button(box,"In-app settings",()=>{
    hide();
    if(!el("activityPanel").open)el("activityBell").click();
    el("activityPrefs").open=true;
    found.focus();
  });
}
function toggle(root,text,id,value=false){
  const label=add(root,"label","","toggle118");
  add(label,"span",text);
  const input=add(label,"input");
  input.type="checkbox";input.id=id;input.checked=value;
  return input;
}
function vapid(key){
  if(typeof key!=="string"||!key)return;
  try{
    const raw=atob(key.replace(/-/g,"+").replace(/_/g,"/"));
    if(raw.length===65&&raw.charCodeAt(0)===4)return Uint8Array.from(raw,c=>c.charCodeAt(0));
  }catch{}
}
function blocked(root){
  const box=add(root,"section","","block118");
  if(install){
    add(box,"h3","Add the Academy to your Home Screen");
    caption(box,"In Safari, open Share and choose Add to Home Screen. Launch the app from its icon and sign in to set up notifications.");
  }else if(!supported){
    add(box,"h3","Push notifications unavailable");
    caption(box,"This browser or device doesn’t support push notifications. Try a current browser outside private browsing.");
  }else{
    add(box,"h3","Notifications blocked");
    caption(box,ios?"Allow notifications for this app in iPhone or iPad Settings, then reopen it.":
      "Allow notifications for this site in your browser and device settings, then try again.");
    button(box,"Check again",()=>open(false));
  }
  fallback(root);
}
function preferences(root,data,feedback=""){
  const {device}=data;
  const key=vapid(data.key);
  const form=add(root,"form","","prefs118");
  const intro=add(form,"div","","intro118");
  add(intro,"strong",device?"On for this device":"Off on this device");
  caption(intro,"Choose what can appear on your lock screen. Other devices keep their own settings.");
  const choices=[];
  for(const [group,topics] of groups){
    if(group==="Admin only"&&!data.admin)continue;
    const section=add(form,"fieldset","","block118");
    add(section,"legend",group);
    const grid=add(section,"div","","choices118");
    // Existing subscribers can still opt out of an archived alert.
    const options=group==="Academy" && device?.topics.includes("youtube")
      ? [...topics,["youtube","Archived puzzle alerts"]] : topics;
    for(const [code,label] of options){
      const input=toggle(grid,label,"push118-"+code,!!device?.topics.includes(code));
      input.value=code;
      choices.push(input);
    }
  }
  const quietBox=add(form,"div","","block118");
  const quiet=toggle(quietBox,"Quiet hours","quiet118",!!device?.quiet);
  const times=add(quietBox,"div","","times118");
  const clock=(text,value)=>{
    const label=add(times,"label",text),field=add(label,"input");
    field.type="time";field.value=value.slice(0,5);
    return field;
  };
  const start=clock("From",device?.start||"22:00"),end=clock("Until",device?.end||"08:00");
  let tz=device?.zone||zone;
  const timeNote=caption(quietBox);
  const setTimes=()=>{
    times.hidden=!quiet.checked;
    timeNote.textContent=quiet.checked?"No pushes during this window · "+tz.replaceAll("_"," "):"Allow alerts at any time.";
  };
  quiet.onchange=setTimes;setTimes();
  if(tz!==zone){
    const change=button(quietBox,"Use this device’s time zone",()=>{tz=zone;change.remove();setTimes()});
  }
  const controls=add(form,"div","","controls118");
  const output=status(controls,feedback);
  const save=add(controls,"button",device?"Save changes":"Enable on this device","primary");
  save.type="submit";
  const disable=device&&button(controls,"Turn off",async()=>{
    if(writing||!active()||!sub||!form.isConnected)return;
    const item=sub;
    lock(true);
    output.textContent="Turning off…";
    const ticket=++revision;
    try{sync()}catch{}
    const [local,remote]=await Promise.allSettled([unsubscribe(item),ask("disable",{endpoint:item.endpoint})]);
    lock(false);
    if(ticket!==revision||!active())return;
    if(local.value!==true&&remote.value?.disabled!==true){
      output.textContent="Couldn’t confirm. Retry or block this site in your device settings.";
      return;
    }
    sub=null;
    root.replaceChildren();
    preferences(root,{...data,device:null},remote.value?.disabled?"Notifications turned off.":"Disabled on this device. Server cleanup wasn’t confirmed.");
    panel.scrollTop=0;
  });
  function lock(busy){
    writing=busy;
    for(const box of choices)box.disabled=busy;
    for(const field of [quiet,start,end])field.disabled=busy;
    save.disabled=busy||(!device&&!key);
    if(disable)disable.disabled=busy;
  }
  if(!device&&!key){
    save.disabled=true;
    output.textContent="Push delivery isn’t configured yet. You can still use in-app alerts.";
  }
  const update=()=>{
    save.textContent=(device?"Save changes":"Enable on this device");
    if(key||device)output.textContent="";
  };
  form.oninput=update;
  form.onsubmit=async e=>{
    e.preventDefault();
    if(!form.isConnected||!active()||writing)return;
    const topics=choices.filter(c=>c.checked).map(c=>c.value);
    if(!topics.length){output.textContent="Choose at least one alert.";return}
    if(!start.value||!end.value||quiet.checked&&start.value===end.value){
      output.textContent="Choose different start and end times.";return;
    }
    try{
      localStorage.setItem("gm-push-check118","1");
      localStorage.removeItem("gm-push-check118");
    }catch{
      output.textContent="Allow site storage on this device before enabling push notifications.";
      return;
    }
    const ticket=++revision;
    const current=()=>ticket===revision&&active()&&form.isConnected;
    const payload={topics,quiet:quiet.checked,start:start.value,end:end.value,zone:tz};
    lock(true);
    output.textContent="Saving…";
    let created;
    try{
      // Call permission directly from this submit gesture, never from startup.
      const permission=Notification.permission==="default"?await Notification.requestPermission():Notification.permission;
      if(!current())return;
      if(permission==="denied"){root.replaceChildren();blocked(root);panel.scrollTop=0;return}
      if(permission!=="granted"){output.textContent="Permission wasn’t granted. You can try again.";return}
      const existing=await reg.pushManager.getSubscription();
      if(!current())return;
      if((existing?.endpoint||"")!==(sub?.endpoint||"")||binding()?.owner&&binding().owner!==owner)
        throw Error("changed");
      if(!existing){
        if(!key)throw Error("key");
        created=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
        if(!current()){await unsubscribe(created);return}
      }
      const item=existing||created;
      sub=item;
      const result=await ask("save",{...payload,subscription:item.toJSON()});
      if(!active()){if(created)await unsubscribe(created);return}
      if(!valid(result)||!result.device)throw Error(result?.error||"save");
      // A save acknowledged after closing the dialog is still a valid opt-in.
      sync(result.device.id,result.admin,result.device.topics);
      created=null;
      if(current()){
        output.textContent="Saved on this device.";
        if(!device){
          const y=panel.scrollTop;
          root.replaceChildren();
          preferences(root,result,"Saved on this device.");
          panel.scrollTop=y;
        }
      }
    }catch(error){
      if(created){await unsubscribe(created);if(sub===created)sub=null;}
      if(current()){
        const problem={
          subscription:"This browser subscription couldn’t be verified. Reopen settings or try another device.",
          limit:"Too many attempts or devices. Wait a minute or disable alerts on another device.",
          unavailable:"Push delivery isn’t available yet. Try again later.",
          quiet:"Check your quiet hours and time zone.",
          changed:"This device changed. Close and reopen notification settings."
        };
        output.textContent=problem[error.message]||"Couldn’t save. Check your connection and reopen settings to try again.";
      }
    }finally{lock(false)}
  };
  fallback(root);
}

function editor(root,data){
  if(!data.admin||admin.hidden){hide();return}
  const count=Number.isSafeInteger(data.audience)&&data.audience>0?data.audience:0;
  const audience=count.toLocaleString()+" opted-in "+(count===1?"device":"devices");
  const form=add(root,"form","","editor118");
  add(form,"strong",audience);
  caption(form,"Only subscribed devices receive this. Your devices are excluded. You can send one announcement per hour.");
  function field(title,tag,max){
    const label=add(form,"label","", "field118");
    const row=add(label,"span",title);
    const counter=add(row,"small","0 / "+max);
    const input=add(label,tag);input.required=true;input.maxLength=max;
    input.autocomplete="off";
    if(tag==="textarea")input.rows=4;
    input.oninput=()=>{counter.textContent=input.value.length+" / "+max};
    return input;
  }
  const title=field("Title","input",60),body=field("Message","textarea",180);
  const message=status(form);
  const next=add(form,"button","Preview announcement","primary");next.type="submit";
  form.onsubmit=e=>{
    e.preventDefault();
    if(!active()||admin.hidden)return;
    const clean=s=>s.replace(/\s+/g," ").trim();
    const draft={title:clean(title.value),body:clean(body.value)};
    if(!draft.title||!draft.body){message.textContent="Enter a title and message.";return}
    form.hidden=true;
    const preview=add(root,"div","","editor118");
    add(preview,"strong","Preview only · "+audience);
    const sample=add(preview,"div","","preview118");
    add(sample,"small","Grandmaster Academy");
    add(sample,"strong",draft.title);
    add(sample,"p",draft.body);
    const output=status(preview,count?"Nothing has been sent.":"No devices are subscribed yet.");
    const controls=add(preview,"div","","controls118");
    const back=button(controls,"Edit",()=>{preview.remove();form.hidden=false;title.focus()});
    const queue=button(controls,"Queue announcement",async()=>{
      if(queue.disabled||!count||admin.hidden||!active()||!preview.isConnected)return;
      if(!confirm("Queue this announcement for "+audience+"? This can’t be undone."))return;
      const ticket=++revision;
      // A retry of the same draft must not create another broadcast after a lost response.
      if(lastAttempt?.title!==draft.title||lastAttempt?.body!==draft.body)
        lastAttempt={...draft,confirm:true,nonce:crypto.randomUUID()};
      back.disabled=queue.disabled=true;
      output.textContent="Queuing…";
      try{
        const result=await ask("broadcast",lastAttempt);
        if(ticket!==revision||!active()||admin.hidden)return;
        if(result?.error==="cooldown"||result?.error==="confirm"||result?.error==="limit"){
          const reasons={
            cooldown:"An announcement may already be queued. Only one is allowed per hour.",
            confirm:"Check the title and message. Remove any special control characters.",
            limit:"Too many requests. Wait a minute and try again."
          };
          output.textContent=reasons[result.error];
          back.disabled=queue.disabled=false;
          return;
        }
        if(!Number.isSafeInteger(result?.queued)||result.queued<0)throw Error("broadcast");
        lastAttempt=null;
        controls.remove();form.remove();
        output.textContent="Queued for "+result.queued.toLocaleString()+" "+(result.queued===1?"device":"devices")+".";
      }catch{
        if(ticket!==revision||!active())return;
        output.textContent="Couldn’t confirm. Retry the unchanged announcement to check the same request.";
        back.disabled=queue.disabled=false;
      }
    },"primary");
    queue.disabled=!count;
    panel.scrollTop=0;
    back.focus();
  };
}
async function open(broadcast){
  if(!active()||window.inMatch||broadcast&&admin.hidden)return;
  posting=broadcast;
  const ticket=++revision;
  const current=()=>ticket===revision&&panel.open&&active();
  panel.replaceChildren();
  const head=add(panel,"div","","heading115");
  const line=add(head,"div","","titleLine115");
  add(line,"h2",broadcast?"New announcement":"Push notifications").id="pushTitle118";
  panel.setAttribute("aria-labelledby","pushTitle118");
  button(line,"×",hide,"close115").setAttribute("aria-label","Close notifications");
  const root=add(panel,"div","","content115");
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;
  if(!broadcast&&(!supported||Notification.permission==="denied"))return blocked(root);
  const state=status(root,"Checking settings…");
  try{
    if(writing)throw Error("busy");
    const data=broadcast?await ask("settings",{endpoint:""}):await inspect(ticket);
    if(!current())return;
    if(!valid(data))throw Error("settings");
    root.replaceChildren();
    if(broadcast)editor(root,data);else preferences(root,data);
  }catch{
    if(!current())return;
    state.textContent=writing?"A change is still being saved.":"Couldn’t load notification settings.";
    button(root,"Try again",()=>open(broadcast));
    if(!broadcast)fallback(root);
  }
}
for(const id of ["pushAccount118","pushOpen118"])el(id).onclick=()=>open(false);
el("broadcast118").onclick=()=>open(true);

