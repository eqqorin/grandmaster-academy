import {rpc} from "./gallery.js?v=99";
import {signedIn} from "./account.js?v=99";
import {request} from "./online.js?v=104";
import {challenge112} from "./challenge112.js?v=112";
import {pickShare112,shareCard112} from "./share112.js?v=112";

const symbols = {
  mail:"M3 5h18v14H3zM3 6l9 7 9-7",
  back:"M20 12H4m7-7-7 7 7 7",
  close:"M6 6l12 12M6 18 18 6",
  search:"M17 10a7 7 0 1 0-14 0 7 7 0 0 0 14 0Zm-2 5 6 6",
  send:"M3 11 21 3l-8 18-2-8-8-2Zm8 2L21 3",
  crown:"M5 17 2 6l6 4 4-7 4 7 6-4-3 11H5Zm1 4h12",
  flag:"M5 21V4c6-4 8 4 15 0v10c-7 4-9-4-15 0",
  plus:"M12 4v16M4 12h16",
  swords:"M4 3l4 1 12 16M14 19l5-5M4 3l1 5 10 8M4 20l6-7M5 14l5 5M14 8l3-4 4-1-1 5-4 3"
};
function icon(name) {
  const el=document.createElementNS("http://www.w3.org/2000/svg","svg");
  el.setAttribute("viewBox","0 0 24 24");
  el.setAttribute("aria-hidden","true");
  const path=document.createElementNS(el.namespaceURI,"path");
  path.setAttribute("d",symbols[name]);
  el.append(path);
  return el;
}
function add(parent,tag,cls,text) {
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!=null)el.textContent=text;
  parent.append(el);
  return el;
}
function button(parent,label,click,symbol) {
  const b=add(parent,"button","mailAction112");
  b.type="button";
  b.onclick=click;
  if(symbol) {
    b.title=label;
    b.setAttribute("aria-label",label);
    b.append(icon(symbol));
  }else b.textContent=label;
  return b;
}
function founder(parent) {
  const mark=add(parent,"span","mailFounder112","Founder");
  mark.prepend(icon("crown"));
}
function timestamp(parent,value) {
  const d=new Date(value);
  if(!value || !Number.isFinite(d.getTime()))return;
  const today=d.toDateString()===new Date().toDateString();
  const options=today ? {hour:"numeric",minute:"2-digit"} : {month:"short",day:"numeric"};
  const time=add(parent,"time","",d.toLocaleString(undefined,options));
  time.dateTime=d.toISOString();
  time.title=d.toLocaleString();
  time.setAttribute("aria-label",time.title);
}
function fitDialog() {
  if(!dialog?.open || !window.visualViewport)return;
  const {height,offsetTop}=window.visualViewport;
  dialog.style.setProperty("--mailHeight",Math.floor(height)+"px");
  dialog.style.setProperty("--mailTop",Math.round(offsetTop)+"px");
  dialog.classList.toggle("mailShort112",height<490);
}
let dialog, current;
function stop() {
  clearTimeout(current?.timer);
  current=null;
}
function closeMail() {
  stop();
  if(dialog?.open)dialog.close();
  dialog?.replaceChildren();
}
function setup() {
  dialog=add(document.body,"dialog");
  dialog.id="messages112";
  dialog.setAttribute("aria-labelledby","mailTitle112");
  dialog.oncancel=e=>{e.preventDefault();closeMail();};
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)closeMail();
  };
  dialog.onclose=()=>{if(!dialog.open)closeMail();};
  for(const event of ["identityChanged","liveStart","visit","pagehide"])window.addEventListener(event,closeMail);
  window.visualViewport?.addEventListener("resize",fitDialog);
  window.visualViewport?.addEventListener("scroll",fitDialog);
  window.addEventListener("offline",()=>{
    if(!current)return;
    clearTimeout(current.timer);
    current.status.textContent="Offline. Messages will refresh when you reconnect.";
    current.controls();
  });
  const resume=()=>{
    const s=current;
    if(!s)return;
    clearTimeout(s.timer);
    if(!signedIn() || window.inMatch)return closeMail();
    if(!document.hidden && !s.busy && !s.loading)sync(s);
  };
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("online",resume);
}
function valid(s) {
  return current===s && dialog.open && signedIn() && !window.inMatch;
}
function schedule(s,delay) {
  clearTimeout(s.timer);
  if(valid(s) && !document.hidden && navigator.onLine && !s.busy)
    s.timer=setTimeout(()=>sync(s),delay);
}
function errorText(code) {
  if(code==="slow")return "Too many requests. Please wait a moment.";
  if(code==="unavailable")return "This chat is unavailable. You must be mutual friends to message.";
  if(code==="invalid")return "Check your message and try again.";
  return "Couldn’t refresh messages. Reconnecting…";
}
function drawInbox(s,items) {
  const focus=s.feed.contains(document.activeElement) && document.activeElement.dataset.handle;
  const offset=s.feed.scrollTop;
  s.feed.replaceChildren();
  if(!items.length) {
    const empty=add(s.feed,"div","mailEmpty112");
    empty.append(icon("mail"));
    add(empty,"b","",s.search.value?"No friends found":"No conversations yet");
    add(empty,"p","",s.search.value?"Try another username.":"Follow each other to start a private chat.");
    if(!s.search.value)button(empty,"Find players",()=>{closeMail();window.page("players");});
  }
  let restore;
  for(const item of items) {
    const b=button(s.feed,"",()=>messages112(item.handle));
    b.className="mailPerson112";
    b.dataset.handle=item.handle;
    b.classList.toggle("unread112",item.unread>0);
    if(item.handle===focus)restore=b;
    const initial=add(b,"span","mailAvatar112",item.handle[0].toUpperCase());
    initial.setAttribute("aria-hidden","true");
    const labels=add(b,"span","mailLabels112");
    const who=add(labels,"span","mailWho112");
    add(who,"b","",item.handle);
    if(item.founder)founder(who);
    add(labels,"span","mailPreview112",item.preview||"Start a conversation");
    const tail=add(b,"span","mailTail112");
    timestamp(tail,item.sent);
    if(item.unread>0) {
      const badge=add(tail,"span","mailCount112",item.unread>99?"99+":item.unread);
      badge.setAttribute("aria-label",item.unread+" unread");
    }
  }
  s.feed.scrollTop=offset;
  restore?.focus({preventScroll:true});
}
function message(s,item) {
  const row=document.createElement("article");
  row.className="mailRow112"+(item.mine?" mine112":"");
  row.setAttribute("aria-label",item.mine?"You":s.handle);
  const bubble=add(row,"div","mailBubble112");
  if(item.kind==="welcome") {
    bubble.classList.add("mailWelcome112");
    add(bubble,"b","",item.mine?"Your automatic welcome":"Welcome from "+s.handle);
  }
  if(item.kind==="puzzle" || item.kind==="game")bubble.append(shareCard112(item));
  else add(bubble,"p","",item.body);
  const foot=add(bubble,"div","mailStamp112");
  if(item.kind==="welcome")add(foot,"span","","Automated");
  timestamp(foot,item.sent);
  if(!item.mine && item.kind!=="welcome") {
    const report=button(foot,"Report message",()=>{
      if(valid(s) && !s.busy && confirm("Hide this message and send it to Academy support for review?"))
        sync(s,"report_dm",{id:item.id});
    },"flag");
    report.classList.add("mailReport112");
  }
  return row;
}
function drawThread(s,data,scroll) {
  if(data.founder && !s.who.querySelector(".mailFounder112"))founder(s.who);
  if(!data.founder)s.who.querySelector(".mailFounder112")?.remove();
  const {feed}=s;
  const near=feed.scrollHeight-feed.clientHeight-feed.scrollTop<70;
  const ids=new Set(data.items.map(m=>m.id));
  for(const [id,el] of s.nodes)if(!ids.has(id)){el.remove();s.nodes.delete(id);}
  if(!s.nodes.size)feed.replaceChildren();
  let fresh=false;
  if(!data.items.length) {
    add(feed,"div","mailEmpty112","Say hello to "+s.handle+" or share a puzzle.");
  }
  for(const item of data.items) {
    if(s.nodes.has(item.id))continue;
    const row=message(s,item);
    s.nodes.set(item.id,row);
    feed.append(row);
    fresh=true;
    if(item.kind==="welcome" && !item.mine)window.dispatchEvent(new Event("welcomeRead112"));
  }
  if(near || scroll)s.latest();
  else if(fresh)s.newest.hidden=false;
}

// Attach a fresh nonce once per send. If delivery was interrupted the same
// nonce can be retried, so reopening the connection cannot double-post.
async function sync(s,op=s.handle?"thread":"inbox",args={}) {
  if(!valid(s)||s.busy)return;
  clearTimeout(s.timer);
  const writing=op==="dm"||op==="report_dm";
  if(!navigator.onLine) {
    s.status.textContent="Offline. Reconnect to send or read messages.";
    s.controls();
    return;
  }
  if(!writing && (document.hidden || s.overlay || document.querySelector("#share112[open],#challenge112[open]"))) {
    schedule(s,4000);
    return;
  }
  const ticket=++s.serial;
  const payload=s.handle?{handle:s.handle,...args}:{search:s.search.value.trim()};
  s.busy=writing;
  s.loading=true;
  s.controls();
  let delay=window.academyEco?15000:s.handle?4500:10000;
  try {
    const data=await rpc("academy_chat112",{op,payload});
    if(!valid(s)||ticket!==s.serial)return;
    if(data?.error || !Array.isArray(data?.items)) {
      if(data?.error==="unavailable" && op==="dm" && args.kind==="game") {
        s.status.textContent="This game can no longer be shared.";
        return;
      }
      if(data?.error==="unavailable") {
        s.ready=false;
        s.feed.replaceChildren();
        s.nodes.clear();
        s.signature=null;
      }
      s.status.textContent=errorText(data?.error);
      delay=15000;
      return;
    }
    if(Number.isSafeInteger(data.unread))window.dispatchEvent(new CustomEvent("mail112",{detail:{unread:data.unread}}));
    if(!s.ready || writing || !s.retry)s.status.textContent="";
    s.ready=true;
    const signature=JSON.stringify([data.items,data.founder]);
    if(signature!==s.signature) {
      if(s.handle)drawThread(s,data,op==="dm");
      else drawInbox(s,data.items);
      s.signature=signature;
    }
    if(op==="dm") {
      if(args.kind==="text" && s.input.value.trim()===args.body) {
        s.input.value="";
        s.input.style.height="";
      }
      s.pending=null;
      s.retry=false;
      s.retryButton.hidden=true;
      s.latest();
    }
    if(op==="report_dm")s.status.textContent="Reported to support and hidden.";
  }catch {
    if(!valid(s)||ticket!==s.serial)return;
    if(op==="dm") {
      s.retry=true;
      s.status.textContent="Delivery unconfirmed.";
      s.retryButton.hidden=false;
    }else s.status.textContent=writing?"Couldn’t confirm your report. Try again.":errorText();
    delay=12000;
  }finally {
    if(valid(s)&&ticket===s.serial) {
      s.busy=s.loading=false;
      s.controls();
      schedule(s,delay);
    }
  }
}

function buildThread(s,bar) {
  button(bar,"Back to messages",()=>messages112(),"back").id="dmBack112";
  s.who=add(bar,"div","mailIdentity112");
  add(s.who,"h2","",s.handle).id="mailTitle112";
  const challenge=button(bar,"Challenge",async()=>{
    if(!s.ready||s.busy||s.overlay)return;
    s.overlay=true;
    try {
      if(await challenge112(s.handle) && valid(s))closeMail();
    }catch{if(valid(s))s.status.textContent="Challenge unavailable. Try again.";}
    finally{s.overlay=false;}
  },"swords");
  challenge.id="dmChallenge112";
  add(challenge,"span","","Challenge");
  const options=button(bar,"Player options",()=>toggle(menu,options));
  options.title="Player options";
  options.setAttribute("aria-label","Player options");
  options.textContent="•••";
  const menu=add(dialog,"div","mailTray112");
  menu.hidden=true;
  button(menu,"View profile",()=>{closeMail();window.openAcademyPlayer(s.handle);});
  button(menu,"Block player",async()=>{
    if(s.busy||!confirm("Block "+s.handle+"? This ends the friendship, removes direct messages and prevents private invitations."))return;
    s.busy=true;
    ++s.serial;
    s.controls();
    try {
      await request("social",{task:"block",name:s.handle});
      if(valid(s)) {
        window.dispatchEvent(new Event("friendBlocked112"));
        messages112();
      }
    }catch{
      if(valid(s)) {
        s.busy=s.loading=false;
        s.status.textContent="Couldn’t block this player. Try again.";
        s.controls();
        schedule(s,9000);
      }
    }
  });
  add(dialog,"small","mailPrivacy112","Latest 60 messages · Ending the friendship clears this chat.");
  const stream=add(dialog,"div","mailStream112");
  s.feed=add(stream,"div","mailFeed112");
  s.feed.setAttribute("role","log");
  s.feed.setAttribute("aria-label","Conversation with "+s.handle);
  s.feed.tabIndex=0;
  s.latest=()=>{s.feed.scrollTop=s.feed.scrollHeight;s.newest.hidden=true;};
  s.newest=button(stream,"New messages ↓",s.latest);
  s.newest.classList.add("mailLatest112");
  s.newest.hidden=true;
  s.feed.onscroll=()=>{if(s.feed.scrollHeight-s.feed.clientHeight-s.feed.scrollTop<42)s.newest.hidden=true;};
  add(dialog,"div","mailStatus112").append(s.status,s.retryButton);
  const tray=add(dialog,"div","mailTray112");
  tray.hidden=true;
  function toggle(which,target) {
    const open=which.hidden;
    menu.hidden=tray.hidden=true;
    which.hidden=!open;
    share.setAttribute("aria-expanded",String(!tray.hidden));
    options.setAttribute("aria-expanded",String(!menu.hidden));
    if(!open)target.focus();
  }
  for(const type of ["game","puzzle"])button(tray,"Share "+type,async()=>{
    if(s.busy||!s.ready||s.overlay)return;
    toggle(tray,share);
    s.overlay=true;
    try {
      const attachment=await pickShare112(type);
      if(attachment && valid(s))send({kind:attachment.kind,ref:String(attachment.ref),body:""});
    }catch{if(valid(s))s.status.textContent="Sharing failed. Try again.";}
    finally{s.overlay=false;}
  });
  const form=add(dialog,"form","mailWrite112");
  const share=button(form,"Share a game or puzzle",()=>toggle(tray,share),"plus");
  share.id="dmShare112";
  share.setAttribute("aria-expanded","false");
  options.setAttribute("aria-expanded","false");
  const input=s.input=add(form,"textarea");
  input.id="dmBody112";
  input.rows=1;
  input.maxLength=500;
  input.placeholder="Message "+s.handle;
  input.setAttribute("aria-label","Message "+s.handle);
  input.autocomplete="off";
  input.oninput=()=>{
    const bottom=s.feed.scrollHeight-s.feed.scrollTop-s.feed.clientHeight<42;
    input.style.height="auto";
    input.style.height=input.scrollHeight+2+"px";
    if(bottom)s.latest();
    s.controls();
  };
  input.onkeydown=e=>{
    if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&!matchMedia("(pointer:coarse)").matches){
      e.preventDefault();
      if(!submit.disabled)form.requestSubmit();
    }
  };
  const submit=button(form,"Send message",null,"send");
  submit.id="dmSend112";
  submit.type="submit";
  function send(args) {
    if(!valid(s)||!s.ready||s.busy)return;
    if(!s.pending || s.pending.body!==args.body || s.pending.kind!==args.kind || s.pending.ref!==args.ref)
      s.pending={...args,nonce:crypto.randomUUID()};
    sync(s,"dm",s.pending);
  }
  form.onsubmit=e=>{
    e.preventDefault();
    if(!submit.disabled)send({kind:"text",body:input.value.trim(),ref:null});
  };
  s.retryButton.onclick=()=>{if(s.pending)send(s.pending);};
  s.controls=()=>{
    const disabled=s.busy || !s.ready || !navigator.onLine;
    submit.disabled=disabled || !input.value.trim();
    challenge.disabled=share.disabled=s.retryButton.disabled=disabled;
    input.readOnly=!s.ready || s.busy;
  };
}

export function messages112(handle="") {
  if(!signedIn()||window.inMatch)return;
  if(typeof handle!=="string" || !/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(handle))handle="";
  if(!dialog)setup();
  stop();
  dialog.replaceChildren();
  const s=current={handle,serial:0,nodes:new Map(),controls:()=>{}};
  const bar=add(dialog,"div","mailHead112");
  s.status=document.createElement("span");
  s.status.setAttribute("role","status");
  s.status.textContent="Loading messages…";
  s.retryButton=button(document.createDocumentFragment(),"Retry",()=>{});
  s.retryButton.hidden=true;
  if(handle)buildThread(s,bar);
  else {
    bar.append(icon("mail"));
    add(bar,"h2","","Messages").id="mailTitle112";
    const label=add(dialog,"label","mailSearch112");
    label.append(icon("search"));
    const input=s.search=add(label,"input");
    input.id="mailSearch112";
    input.type="search";
    input.maxLength=20;
    input.autocomplete="off";
    input.placeholder="Search friends";
    input.setAttribute("aria-label","Search friends");
    input.oninput=()=>{
      ++s.serial;
      s.loading=false;
      s.signature=null;
      s.feed.replaceChildren();
      schedule(s,250);
    };
    add(dialog,"div","mailStatus112").append(s.status);
    s.feed=add(dialog,"div","mailFeed112 mailList112");
    s.feed.setAttribute("aria-label","Friends and recent messages");
    s.feed.setAttribute("role","region");
  }
  s.feed.id="mailFeed112";
  const close=button(bar,"Close messages",closeMail,"close");
  close.id="mailClose112";
  close.autofocus=true;
  s.controls();
  if(!dialog.open)dialog.showModal();
  close.focus({preventScroll:true});
  fitDialog();
  sync(s);
}
