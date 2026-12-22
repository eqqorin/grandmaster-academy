import {styleTitle123} from "./titles123.js?v=123";
import {rpc} from "./gallery.js?v=123";
const el=id=>document.getElementById(id);
const fonts=[["classic","Classic",0],["book","Book",0],["mono","Notation",1],["rounded","Rounded",10],["display","Royal",30]];
const badges=[["","No title",0],["scout","Puzzle Scout",1],["tactician","Tactician",10],["master","Tactics Master",30],["grandmaster","Academy Grandmaster",100]];
const badgeName=key=>key?badges.find(([id])=>id===key)?.[1]||"":"";
const say=msg=>{el("notice82").textContent=msg;};
const form=el("edit82"), details=el("custom82"), controls=form.querySelector("fieldset");
let account,load,source,photo="",working=false;
async function card(args={}){
  const data=await rpc("academy_card",args);
  if(data?.error==="limit")throw Error("Too many changes. Try again in a minute.");
  if(data?.error==="conflict")throw Error("Your profile changed elsewhere. Reload to see it.");
  if(!data?.name)throw Error("Profile unavailable.");
  return data;
}
function picture(box,value,piece=1){
  if(!value){box.replaceChildren(window.academyPiece(piece));return;}
  const img=new Image();
  img.className="photo82";
  img.alt="";
  img.src="data:image/jpeg;base64,"+value;
  box.replaceChildren(img);
}
// Registration titles are automatic and independent of the selectable puzzle badge.
function earlyTitle(target,key){
  const titles=new Map([["founder",["♛ Founding Member","1–100"]],
    ["pioneer",["♜ Academy Pioneer","101–500"]],["generation",["♞ First Generation","501–1,000"]]]);
  const reward=titles.get(key);
  target.hidden=!reward;
  target.textContent=reward?.[0]||"";
  target.title=reward?"Permanent profile title · Registrations "+reward[1]:"";
}
async function playtestTitle(handle, targets){
  const owner=window.academyLocalProfile;
  try {
    const {title}=await rpc("academy_beta100",{op:"title",payload:{handle}});
    if(owner!==window.academyLocalProfile || !["First Knight","Royal Scout"].includes(title))return;
    for(const target of targets){
      if(!target?.isConnected)continue;
      let award=target.nextElementSibling;
      if(!award?.classList.contains("playtestAward104")){
        award=document.createElement("span");
        award.className="early86 playtestAward104";
        target.after(award);
      }
      award.textContent=title;
      // The profile style and playtest title are independent requests.
      if(target.classList.contains("titleLook123")){
        styleTitle123(award,{font:Number(target.dataset.titleFont123),color:Number(target.dataset.titleColor123)});
      }
    }
  }catch{ /* Profile rendering works independently of the playtest. */ }
}
function myPlaytestTitle(){
  if(account?.mine)playtestTitle(account.name,[el("myTitle86"),el("lobbyTitle86")]);
}
window.addEventListener("titleEarned104",myPlaytestTitle);
function apply(data){
  account=data;
  myPlaytestTitle();
  for(const id of ["myTitle86","lobbyTitle86"])earlyTitle(el(id),data.earlyTitle);
  picture(el("me78").querySelector(".avatar78"),data.photo,4);
  picture(el("avatar79"),data.photo);
  for(const id of ["user78","identity"])el(id).dataset.face82=data.font;
}
function mine(){
  return load??=card().then(data=>{if(data.mine)apply(data);}).finally(()=>{load=null;});
}
window.addEventListener("academyReady",()=>{mine().catch(()=>{});});
function choices(target,items,value){
  target.replaceChildren(...items.map(([id,label,n])=>{
    const locked=account.clean<n;
    const o=new Option(label+(locked?" · "+n+" clean":""),id);
    o.disabled=locked;
    return o;
  }));
  target.value=value;
}
function preview(){
  el("nickname82").dataset.face82=el("font82").value;
  el("title82").textContent=badgeName(el("badge82").value);
  el("count82").textContent=el("bio82").value.length+" / 240";
}
function setPhoto(value){
  photo=value;
  picture(el("portrait82"),photo);
  el("remove82").hidden=!photo;
}
function clearCrop(){
  source?.close();
  source=null;
  el("crop82").hidden=true;
  el("file82").value="";
}
function fill(){
  clearCrop();
  controls.disabled=account.held;
  form.hidden=false;
  el("load82").hidden=true;
  el("nickname82").textContent=account.name;
  el("bio82").value=account.bio;
  setPhoto(account.photo);
  choices(el("font82"),fonts,account.font);
  choices(el("badge82"),badges,account.badge);
  const n=account.clean;
  const next=badges.find(([, ,goal])=>goal>n);
  el("reward82").textContent=next?n+" / "+next[2]+" clean solves to unlock "+next[1]:n+" clean solves · All styles unlocked";
  el("earned82").max=next?.[2]||100;
  el("earned82").value=n;
  preview();
  if(account.held)say("Profile editing is paused. Contact support for help.");
}
async function edit(){
  if(working)return;
  working=true;
  say("Loading profile…");
  form.hidden=el("load82").hidden=true;
  try{
    await mine();
    say("");
    fill();
  }catch{say("Couldn’t load your profile. Check your connection.");el("load82").hidden=false;}
  finally{working=false;}
}
details.ontoggle=()=>{if(details.open)edit();else if(!working)clearCrop();};
el("load82").onclick=edit;
el("cancel82").onclick=()=>{details.open=false;};
el("choose82").onclick=()=>el("file82").click();
el("remove82").onclick=()=>{clearCrop();setPhoto("");say("");};
for(const id of ["bio82","font82","badge82"])el(id).oninput=preview;
function crop(){
  if(!source)return;
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=160;
  const ctx=canvas.getContext("2d",{alpha:false});
  const {width,height}=source;
  const size=Math.min(width,height)*100/el("zoom82").value;
  const x=(width-size)*el("pan82").value/100,y=(height-size)*el("tilt82").value/100;
  ctx.imageSmoothingQuality="high";
  ctx.fillStyle="#34293f";
  ctx.fillRect(0,0,160,160);
  ctx.drawImage(source,x,y,size,size,0,0,160,160);
  // Re-encode the crop only. The original and its metadata stay off the server.
  for(const q of [.86,.72,.52]){
    const uri=canvas.toDataURL("image/jpeg",q);
    const data=uri.split(",")[1];
    if(uri.startsWith("data:image/jpeg;")&&data?.length<=32768){setPhoto(data);return;}
  }
  say("Try a smaller photo.");
}
for(const id of ["zoom82","pan82","tilt82"])el(id).oninput=crop;
el("file82").onchange=async e=>{
  const file=e.target.files[0];
  if(!file||working)return;
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>8*1024*1024){
    say("Choose a JPEG, PNG or WebP up to 8 MB.");return;
  }
  working=controls.disabled=true;
  try{
    const img=await createImageBitmap(file);
    if(!img.width||!img.height||img.width*img.height>50000000||!details.open){img.close();throw Error();}
    clearCrop();
    source=img;
    el("zoom82").value=100;
    el("pan82").value=el("tilt82").value=50;
    el("crop82").hidden=false;
    say("");
    crop();
  }catch{say("Couldn’t open that photo. Try a smaller JPEG or PNG.");}
  finally{working=controls.disabled=false;}
};
form.onsubmit=async e=>{
  e.preventDefault();
  if(working||account.held)return;
  working=controls.disabled=true;
  say("Saving…");
  try{
    apply(await card({action:"save",about:el("bio82").value.trim(),picture:photo,face:el("font82").value,
      title_key:el("badge82").value,expected:account.revision}));
    fill();
    say("Profile saved.");
  }catch(err){
    say(err.message==="Service unavailable"?"Couldn’t save. Check your connection and photo.":err.message);
    el("load82").hidden=false;
  }finally{working=false;controls.disabled=account.held;}
};
export async function showCard(head,username){
  let data;
  try{data=await card({username});}catch{return;}
  if(!head.isConnected)return;
  const name=head.querySelector("h2");
  name.dataset.face82=data.font;
  const avatar=document.createElement("span");
  avatar.className="portrait82";
  avatar.setAttribute("aria-hidden","true");
  if(data.photo)picture(avatar,data.photo);
  else avatar.textContent=username.slice(0,1).toUpperCase();
  name.prepend(avatar);
  const title=document.createElement("span"),bio=document.createElement("p"),actions=document.createElement("div");
  title.className="title82";title.textContent=badgeName(data.badge);
  bio.className="bio82";bio.textContent=data.bio;bio.dir="auto";
  actions.className="cardActions82";
  const early=document.createElement("span");
  early.className="early86";
  earlyTitle(early,data.earlyTitle);
  name.after(early,title,bio,actions);
  playtestTitle(data.name,[early]);
  window.dispatchEvent(new CustomEvent("look115",{detail:{handle:data.name,area:name,face:name.querySelector(".portrait82")}}));
  function button(label,fn){
    const b=document.createElement("button");
    b.textContent=label;
    b.onclick=fn;
    actions.append(b);
    return b;
  }
  if(data.mine){
    button("Edit profile",()=>{
      window.page("account");
      details.open=true;
      details.scrollIntoView({block:"start"});
    });
  }else if(data.photo||data.bio||data.held){
    button("Report profile",()=>{
      window.page("support");
      if(!el("feedbackText").value){
        el("feedbackType").value="help";
        el("feedbackText").value="Please review the profile of "+data.name+". ";
      }
      el("feedbackText").focus();
    });
    if(data.moderator){
      const b=button(data.held?"Allow editing":"Clear & pause profile",async()=>{
        if(!confirm(data.held?"Allow this member to edit again?":"Remove this member’s bio and photo and pause edits?"))return;
        b.disabled=true;
        try{
          await card({action:data.held?"release":"hold",username});
          window.openAcademyPlayer(username);
        }catch{b.textContent="Try again";b.disabled=false;}
      });
    }
  }
  return data.mine===true&&data.name===username;
}
