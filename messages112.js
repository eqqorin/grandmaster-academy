import {rpc} from "./gallery.js?v=123";
import {signedIn} from "./account.js?v=123";
import {request} from "./online.js?v=125";
import {challenge112} from "./challenge112.js?v=123";
import {pickShare112,shareCard112} from "./share112.js?v=123";
import {profile113,avatar113,spectate113} from "./player113.js?v=125";
import {pickPosition113,positionCard113} from "./positions113.js?v=113";
import {createDuel113,duelCard113} from "./duel113.js?v=125";
import {reactions113} from "./social113.js?v=113";

const chat=(op,payload)=>rpc("academy_chat113",{op,payload});
const statusNames={online:"Online",away:"Away",playing:"Playing"};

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
  const s=current;
  const pinned=s?.handle && s.feed.scrollHeight-s.feed.scrollTop-s.feed.clientHeight<42;
  const {height,offsetTop}=window.visualViewport;
  dialog.style.setProperty("--mailHeight",Math.floor(height)+"px");
  dialog.style.setProperty("--mailTop",Math.round(offsetTop)+"px");
  dialog.classList.toggle("mailShort112",height<490);
  if(pinned)s.latest();
}
let dialog, current;
function pauseReads(s) {
  clearTimeout(s.timer);
  clearTimeout(s.hideTyping);
  s.fastUntil=0;
  if(s.queued){s.queued=null;s.status.textContent="";}
  if(s.typingLabel)s.typingLabel.hidden=true;
  typing(s,false);
  // A suspended read should neither block the next foreground sync nor
  // replace it later. A pending send still needs its acknowledgement.
  if(s.loading&&!s.busy){
    s.serial++;
    s.loading=false;
  }
}
function stop() {
  if(current){
    typing(current,false);
    clearTimeout(current.hideTyping);
  }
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
    pauseReads(current);
    current.status.textContent="Offline. Messages will refresh when you reconnect.";
    current.controls();
  });
  const resume=()=>{
    const s=current;
    if(!s)return;
    clearTimeout(s.timer);
    if(!signedIn() || window.inMatch)return closeMail();
    if(document.hidden)return pauseReads(s);
    s.controls();
    if(!s.busy && !s.loading)sync(s);
  };
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("online",resume);
}
function valid(s) {
  return current===s && dialog.open && signedIn() && !window.inMatch;
}
function covered(s) {
  return document.hidden || s.overlay || !!document.querySelector(
    "#share112[open],#challenge112[open],#pos113[open],#duel113[open],#player113[open],#react113[open]"
  );
}
// Send only an activity bit. Never transmit a draft or queue typing on reconnect.
function typing(s,active) {
  if(!s.handle)return;
  clearTimeout(s.endTyping);
  if(!valid(s)||!navigator.onLine||s.muted||s.profile!==window.academyLocalProfile){
    s.typing=false;
    return;
  }
  if(active){
    if(!s.ready||document.hidden)return;
    s.endTyping=setTimeout(()=>typing(s,false),3200);
    if(Date.now()-s.lastTyped<3000)return;
    s.lastTyped=Date.now();
  }else if(!s.typing)return;
  s.typing=active;
  chat("typing",{handle:s.handle,active}).catch(()=>{});
}
function renderPeer(s,data) {
  // Refresh the typing expiry independently of the profile. An unchanged
  // poll shouldn't replace text, avatars, labels or accessible status.
  clearTimeout(s.hideTyping);
  const visible=!!data.typing&&!data.muted&&navigator.onLine&&!document.hidden;
  if(s.typingLabel.hidden===visible)s.typingLabel.hidden=!visible;
  if(visible)s.hideTyping=setTimeout(()=>s.typingLabel.hidden=true,6500);
  const key=JSON.stringify([data.founder,data.status,data.muted,data.game]);
  if(key===s.peerKey&&s.avatarKey===data.avatar)return;
  s.peerKey=key;
  if(data.founder && !s.presence.querySelector(".mailFounder112"))founder(s.presence);
  if(!data.founder)s.presence.querySelector(".mailFounder112")?.remove();
  if(s.avatarKey!==data.avatar||!s.avatar.childElementCount){
    s.avatar.replaceChildren(avatar113(s.handle,data.avatar));
    s.avatarKey=data.avatar;
  }
  const label=statusNames[data.status]||"";
  s.avatar.dataset.status=label;
  s.presenceText.textContent=label;
  s.presenceText.hidden=!label;
  if(data.muted)typing(s,false);
  s.muted=!!data.muted;
  s.mute.textContent=s.muted?"Unmute":"Mute";
  s.muteHint.textContent=s.muted?"Muted. Messages still arrive. Alerts, typing and lobby posts are hidden.":"Mute to hide lobby posts, typing and alerts. You can still chat.";
  s.mutedLabel.hidden=!s.muted;
  s.game=data.game;
  s.watch.hidden=!data.game;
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
    b.classList.toggle("unread112",item.unread>0&&!item.muted);
    if(item.handle===focus)restore=b;
    const initial=add(b,"span","mailAvatar112");
    initial.append(avatar113(item.handle,item.avatar));
    initial.dataset.status=statusNames[item.status]||"";
    initial.setAttribute("aria-hidden","true");
    const labels=add(b,"span","mailLabels112");
    const who=add(labels,"span","mailWho112");
    add(who,"b","",item.handle);
    if(item.founder)founder(who);
    if(statusNames[item.status])add(who,"span","mailMeta113",statusNames[item.status]);
    add(labels,"span","mailPreview112",item.preview||"Start a conversation");
    const tail=add(b,"span","mailTail112");
    timestamp(tail,item.sent);
    if(item.muted)add(tail,"span","mailMeta113","Muted");
    else if(item.unread>0) {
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
  else if(item.kind==="position")bubble.append(positionCard113(item));
  else if(item.kind==="duel")bubble.append(duelCard113(item,s.handle));
  else add(bubble,"p","",item.body);
  const foot=add(bubble,"div","mailStamp112");
  if(item.kind==="welcome")add(foot,"span","","Automated");
  timestamp(foot,item.sent);
  if(item.mine && item.kind!=="welcome")add(foot,"span","mailReceipt113",item.read?"Read":"Sent");
  if(!item.mine && item.kind!=="welcome") {
    const report=button(foot,"Report message",()=>{
      if(valid(s) && !s.busy && confirm("Hide this message and send it to Academy support for review?"))
        sync(s,"report_dm",{id:item.id});
    },"flag");
    report.classList.add("mailReport112");
  }
  if(item.kind!=="welcome"){
    const reactions=reactions113(item,emoji=>{
      if(valid(s)&&!s.busy)sync(s,"react_dm",{id:item.id,emoji});
    });
    reactions.classList.add("mailReactions113");
    bubble.append(reactions);
  }
  return row;
}
function drawThread(s,data,scroll) {
  const {feed}=s;
  const near=feed.scrollHeight-feed.clientHeight-feed.scrollTop<70;
  const ids=new Set(data.items.map(m=>m.id));
  for(const [id,el] of s.nodes)if(!ids.has(id)){el.remove();s.nodes.delete(id);}
  if(!s.nodes.size)feed.replaceChildren();
  let fresh=false,incoming=false;
  if(!data.items.length) {
    add(feed,"div","mailEmpty112","Say hello to "+s.handle+" or share a puzzle.");
  }
  for(const item of data.items) {
    const previous=s.nodes.get(item.id);
    const key=JSON.stringify(item.reactions||[]);
    if(previous && previous.reactionKey===key){
      const receipt=previous.querySelector(".mailReceipt113");
      if(receipt)receipt.textContent=item.read?"Read":"Sent";
      continue;
    }
    const row=message(s,item);
    row.reactionKey=key;
    s.nodes.set(item.id,row);
    if(previous){
      previous.replaceWith(row);
      continue;
    }
    if(s.lastSent!=null&&!item.mine&&item.kind!=="welcome"&&new Date(item.sent).getTime()>=s.lastSent)incoming=true;
    feed.append(row);
    fresh=true;
    if(item.kind==="welcome" && !item.mine)window.dispatchEvent(new Event("welcomeRead112"));
  }
  s.lastSent=Math.max(s.lastSent||0,...data.items.map(m=>new Date(m.sent).getTime()||0));
  if(incoming && !s.muted && !covered(s)){
    s.fastUntil=Date.now()+15000;
    window.dispatchEvent(new Event("incomingDM113"));
  }
  if(near || scroll)s.latest();
  else if(fresh)s.newest.hidden=false;
}

// Only the server can mark a message Sent or Read. While waiting, keep a
// separate local bubble out of the authoritative ID/reaction map.
function sending(s,args){
  s.retryButton.hidden=true;
  s.rejection="";
  s.status.textContent="";
  s.feed.querySelector(".mailEmpty112")?.remove();
  const row=s.optimistic=add(s.feed,"article","mailRow112 mine112");
  row.setAttribute("aria-label","You");
  const bubble=add(row,"div","mailBubble112");
  add(bubble,"span","",args.kind==="text"?args.body:
    ({puzzle:"Practice puzzle",position:"Chess position",game:"Game replay"})[args.kind]);
  add(bubble,"div","mailStamp112","Sending…").setAttribute("role","status");
  s.latest();
}
function failed(s,args,reason,rejected=false){
  s.queued=null;
  s.retry=!rejected;
  s.retryButton.hidden=rejected;
  // Only restore the cleared draft if there hasn't been another edit.
  if(args.kind==="text"&&s.edit===s.sentEdit&&!s.input.value){
    s.input.value=args.body;
    s.resizeInput();
  }
  if(rejected){
    s.pending=null;
    s.status.textContent=s.rejection=reason;
    return;
  }
  const hint=args.kind==="text"&&s.input.value.trim()!==args.body
    ?" “"+args.body.slice(0,32)+(args.body.length>32?"…":"")+"”":"";
  s.status.textContent=(reason||"Delivery unconfirmed.")+hint;
}

// Attach a fresh nonce once per send. If delivery was interrupted the same
// nonce can be retried, so reopening the connection cannot double-post.
async function sync(s,op=s.handle?"thread":"inbox",args={}) {
  if(!valid(s)||s.busy)return;
  clearTimeout(s.timer);
  const writing=!["thread","inbox"].includes(op);
  if(!navigator.onLine) {
    s.status.textContent="Offline. Reconnect to send or read messages.";
    s.controls();
    return;
  }
  if(!writing && covered(s)) {
    schedule(s,4000);
    return;
  }
  const ticket=++s.serial;
  const payload=s.handle?{handle:s.handle,...args}:{search:s.search.value.trim()};
  s.busy=writing;
  s.loading=true;
  s.controls();
  let delay=window.academyEco?10000:s.handle?3000:10000;
  try {
    const data=await chat(op,payload);
    if(!valid(s)||ticket!==s.serial)return;
    if(op==="dm"){s.optimistic?.remove();s.optimistic=null;}
    if(op==="mute"&&!data?.error&&typeof data?.muted==="boolean"){
      s.peerKey=null;
      s.muted=data.muted;
      s.mute.textContent=s.muted?"Unmute":"Mute";
      s.mutedLabel.hidden=!s.muted;
      s.typingLabel.hidden=true;
      s.status.textContent=s.muted?"Muted. Lobby posts, typing and alerts are hidden.":"Unmuted.";
      window.dispatchEvent(new Event("muted113"));
      delay=1200;
      return;
    }
    if(data?.error || !Array.isArray(data?.items)) {
      if(op==="dm" && (data?.error==="blocked" || data?.error==="slow")){
        failed(s,args,data.error==="blocked"
          ?"Message blocked for safety. Please rephrase it."
          :"Please wait a moment before sending again.",true);
        if(data.error==="slow")delay=15000;
        return;
      }
      if(op==="dm")failed(s,args,data?.error?errorText(data.error):"");
      if(data?.error==="unavailable" && op==="dm" && args.kind==="game") {
        s.status.textContent="This game can no longer be shared.";
        s.retry=false;s.retryButton.hidden=true;s.pending=null;
        return;
      }
      if(data?.error==="unavailable" && ["thread","dm"].includes(op)) {
        s.ready=false;
        s.watch.hidden=s.typingLabel.hidden=true;
        s.presenceText.textContent="";
        s.avatar.dataset.status="";
        s.feed.replaceChildren();
        s.nodes.clear();
        s.peerKey=null;
        s.signature=null;
        s.lastSent=null;
      }
      if(op!=="dm")s.status.textContent=errorText(data?.error);
      delay=15000;
      return;
    }
    if(s.handle)renderPeer(s,data);
    const latest=s.muted?null:data.latest;
    if(Number.isSafeInteger(data.unread)&&(s.unread!==data.unread||s.latestId!==latest)){
      s.unread=data.unread;
      s.latestId=latest;
      window.dispatchEvent(new CustomEvent("mail112",{detail:{unread:data.unread,latest}}));
    }
    if(s.status.textContent&&(!s.ready || writing || !s.retry&&s.status.textContent!==s.rejection))s.status.textContent="";
    s.ready=true;
    const signature=JSON.stringify([data.items,data.founder]);
    if(signature!==s.signature) {
      if(s.handle)drawThread(s,data,op==="dm");
      else drawInbox(s,data.items);
      s.signature=signature;
    }
    if(op==="dm") {
      s.pending=null;
      s.retry=false;
      s.retryButton.hidden=true;
      s.fastUntil=Date.now()+15000;
      s.latest();
    }
    // A successful write or a new incoming row briefly speeds up this
    // visible conversation. Do not shorten idle, economy or error delays.
    if(s.handle && !window.academyEco && !covered(s) &&
      Date.now()<s.fastUntil && Date.now()-s.lastUse<45000)delay=1500;
    if(op==="report_dm")s.status.textContent="Reported to support and hidden.";
  }catch {
    if(!valid(s)||ticket!==s.serial)return;
    if(op==="dm") {
      s.optimistic?.remove();s.optimistic=null;
      failed(s,args);
    }else s.status.textContent=writing?"Couldn’t save that change. Try again.":errorText();
    delay=12000;
  }finally {
    if(valid(s)&&ticket===s.serial) {
      s.busy=s.loading=false;
      s.controls();
      if(op==="dm"&&s.queued){
        const next=s.queued;
        s.queued=null;
        if(!s.retry&&navigator.onLine&&!covered(s)&&s.edit===next.edit){
          s.send(next.args);
          return;
        }
        s.controls();
      }
      schedule(s,delay);
    }
  }
}

function buildThread(s,bar) {
  const active=()=>{s.lastUse=Date.now();};
  active();
  bar.addEventListener("pointerdown",active,{passive:true});
  button(bar,"Back to messages",()=>messages112(),"back").id="dmBack112";
  const profile=()=>profile113(s.handle);
  s.avatar=button(bar,"",profile);
  s.avatar.setAttribute("aria-label","View "+s.handle+"’s profile");
  s.avatar.className="mailAvatar112";
  s.who=add(bar,"div","mailIdentity112");
  const title=add(s.who,"h2");
  title.id="mailTitle112";
  button(title,s.handle,profile);
  s.presence=add(s.who,"div","mailPresence113");
  s.presenceText=add(s.presence,"span","mailMeta113");
  s.mutedLabel=add(s.presence,"span","mailMeta113","Muted");
  s.mutedLabel.hidden=true;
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
  button(menu,"View profile",profile);
  s.mute=button(menu,"Mute",()=>{
    if(!s.ready||s.busy)return;
    typing(s,false);
    toggle(menu,options);
    sync(s,"mute",{muted:!s.muted});
  });
  s.mute.id="dmMute113";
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
  s.muteHint=add(menu,"small","mailMeta113");
  const privacy=add(dialog,"div","mailPrivacy112");
  add(privacy,"span","","Latest 60 messages · Ending the friendship clears this chat.");
  s.watch=button(privacy,"Spectate",()=>{if(s.game)spectate113(s.game);});
  s.watch.id="dmWatch113";
  s.watch.hidden=true;
  const stream=add(dialog,"div","mailStream112");
  s.feed=add(stream,"div","mailFeed112");
  s.feed.addEventListener("pointerdown",active,{passive:true});
  s.feed.setAttribute("role","log");
  s.feed.setAttribute("aria-label","Conversation with "+s.handle);
  s.feed.tabIndex=0;
  s.latest=()=>{s.feed.scrollTop=s.feed.scrollHeight;s.newest.hidden=true;};
  s.newest=button(stream,"New messages ↓",s.latest);
  s.newest.classList.add("mailLatest112");
  s.newest.hidden=true;
  s.feed.onscroll=()=>{if(s.feed.scrollHeight-s.feed.clientHeight-s.feed.scrollTop<42)s.newest.hidden=true;};
  s.typingLabel=add(dialog,"div","mailTyping113",s.handle+" is typing…");
  s.typingLabel.setAttribute("role","status");
  s.typingLabel.hidden=true;
  add(dialog,"div","mailStatus112").append(s.status,s.retryButton);
  const tray=add(dialog,"div","mailTray112");
  tray.id="dmTools113";
  tray.hidden=true;
  function toggle(which,target) {
    const open=which.hidden;
    menu.hidden=tray.hidden=true;
    which.hidden=!open;
    share.setAttribute("aria-expanded",String(!tray.hidden));
    options.setAttribute("aria-expanded",String(!menu.hidden));
    if(!open)target.focus();
  }
  for(const type of ["game","puzzle","position","duel"])button(tray,type==="duel"?"Puzzle duel":"Share "+type,async()=>{
    if(s.busy||!s.ready||s.overlay)return;
    toggle(tray,share);
    s.overlay=true;
    try {
      if(type==="duel"){
        const sent=await createDuel113(s.handle);
        s.overlay=false;
        if(sent && valid(s)) {
          await sync(s);
          if(valid(s))s.latest();
        }
        return;
      }
      const attachment=await (type==="position"?pickPosition113():pickShare112(type));
      if(attachment && valid(s))send({kind:attachment.kind,ref:String(attachment.ref),body:attachment.body||""});
    }catch{if(valid(s))s.status.textContent="Sharing failed. Try again.";}
    finally{s.overlay=false;}
  });
  const form=add(dialog,"form","mailWrite112");
  const share=button(form,"Share a game, puzzle or position, or start a duel",()=>toggle(tray,share),"plus");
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
  input.enterKeyHint="send";
  s.edit=0;
  input.onblur=()=>typing(s,false);
  s.resizeInput=()=>{
    if(!input.style.height&&input.scrollHeight<=input.clientHeight)return;
    const bottom=s.feed.scrollHeight-s.feed.scrollTop-s.feed.clientHeight<42;
    input.style.height="";
    if(input.value)input.style.height=input.scrollHeight+2+"px";
    if(bottom)s.latest();
  };
  input.oninput=()=>{
    active();
    ++s.edit;
    if(s.rejection && s.status.textContent===s.rejection)s.status.textContent="";
    s.rejection="";
    if(s.queued){s.queued=null;s.status.textContent="";}
    typing(s,!!input.value.trim());
    s.resizeInput();
    s.controls();
  };
  input.onkeydown=e=>{
    if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){
      e.preventDefault();
      if(!e.repeat&&!submit.disabled)form.requestSubmit();
    }
  };
  const submit=button(form,"Send message",null,"send");
  submit.id="dmSend112";
  submit.type="submit";
  submit.onmousedown=e=>{if(document.activeElement===input)e.preventDefault();};
  function send(args,retry=false) {
    if(!valid(s)||!s.ready||!navigator.onLine)return;
    active();
    // One follow-up may wait in the still-editable composer. Editing cancels
    // its send, and no message is silently posted after a connection failure.
    if(s.busy){
      if(s.optimistic&&!s.queued&&args.kind==="text"&&!retry){
        s.queued={args,edit:s.edit};
        s.status.textContent="Sending next. Edit to cancel.";
        s.controls();
      }
      return;
    }
    // academy_chat113 clears typing in the same transaction as the DM.
    // Avoid a competing HTTP request on the send path.
    clearTimeout(s.endTyping);
    s.typing=false;
    if(!s.pending || s.pending.body!==args.body || s.pending.kind!==args.kind || s.pending.ref!==args.ref)
      s.pending={...args,nonce:crypto.randomUUID()};
    if(args.kind==="text"&&(!retry||s.edit===s.sentEdit&&input.value.trim()===args.body)){
      input.value="";
      input.style.height="";
    }
    s.sentEdit=s.edit;
    sending(s,s.pending);
    sync(s,"dm",s.pending);
  }
  s.send=send;
  form.onsubmit=e=>{
    e.preventDefault();
    if(submit.disabled)return;
    input.focus({preventScroll:true});
    send({kind:"text",body:input.value.trim(),ref:null});
  };
  s.retryButton.onclick=()=>{if(s.pending)send(s.pending,true);};
  s.controls=()=>{
    const disabled=s.busy || !s.ready || !navigator.onLine;
    const empty=!input.value.trim();
    const blocked=empty||!!s.queued||!s.ready||!navigator.onLine||(s.busy&&!s.optimistic);
    if(submit.disabled!==blocked)submit.disabled=blocked;
    if(s.mute.disabled!==disabled)s.mute.disabled=challenge.disabled=share.disabled=s.retryButton.disabled=disabled;
    const locked=!s.ready;
    if(input.readOnly!==locked)input.readOnly=locked;
  };
}

export function messages112(handle="") {
  if(!signedIn()||window.inMatch)return;
  if(typeof handle!=="string" || !/^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(handle))handle="";
  if(!dialog)setup();
  stop();
  dialog.replaceChildren();
  const s=current={handle,serial:0,nodes:new Map(),controls:()=>{},profile:window.academyLocalProfile,lastTyped:0};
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
