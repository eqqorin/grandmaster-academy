import { friendMessages266 } from "./friends266.js";
import { profile113, spectate113 } from "./player113.js?v=125";
import { createDuel113, openDuel265 } from "./duel113.js?v=125";
import { challenge112 } from "./challenge112.js?v=123";
import { rpc } from "./gallery.js?v=123";
import { setupActivity } from "./activity.js?v=122";
import { request, prepareSearch } from "./online.js?v=125";
import { signedIn } from "./account.js?v=220";
const el = (id) => (globalThis.academyViews ?? document).getElementById(id);
const call = (task, params = {}) => request("social", { task, ...params });
function add(root, tag, text = "", cls = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  root.append(n);
  return n;
}
function button(root, text, action, cls) {
  const n = add(root, "button", text, cls);
  n.type = "button";
  n.onclick = async () => {
    if (n.disabled) return;
    n.disabled = true;
    try {
      await action();
    } catch (e) {
      let error =
        root.querySelector(".error66") || add(root, "small", "", "error66");
      error.textContent = e.message || "Please retry.";
    } finally {
      n.disabled = false;
    }
  };
  return n;
}
function row(root) {
  return add(root, "div", "", "social66");
}
function account(root) {
  add(root, "p", "Finish setting up your account to join.");
  button(root, "Account", () => page("account"));
}
let version = 0,
  view = "",
  authRev = 0;
const friendsRoot = el("circle");
// Navigation uses the same routed sections as the main menu, including on phones.
const destinations347=[["circle","Friends"],["players","Players"],["watch","Live games"]];
for(const [id] of destinations347){
  const group=document.createElement("div");
  group.className="community347";
  group.setAttribute("role","navigation");
  group.setAttribute("aria-label","Community");
  for(const [target,label] of destinations347){
    const item=button(group,label,()=>page(target));
    if(target===id)item.setAttribute("aria-current","page");
  }
  el(id).prepend(group);
}
let counts266 = new Map();
let filter347=()=>{};
function updateMessages266(peers) {
  counts266 = peers;
  if(view!=="circle")return;
  const roster=cards.querySelector(".roster266"),extra=cards.querySelector(".extra266");
  if(!roster || !extra)return;
  // The standard social list is capped. Never show a badge for an unread
  // conversation that can't be reached even on a large account.
  const listed=new Set([...roster.querySelectorAll("[data-handle266]")].map(r=>r.dataset.handle266));
  const missing=[...peers.values()].filter(p=>p.unread>0 && !listed.has(p.handle));
  const key=JSON.stringify(missing.map(p=>p.handle));
  if(extra.dataset.key===key)return filter347();
  extra.dataset.key=key;
  extra.hidden=!missing.length;
  extra.replaceChildren();
  if(!missing.length)return filter347();
  add(extra,"h3","More unread conversations");
  for(const p of missing){
    const line=row(extra);
    add(line,"strong",p.handle);
    line.dataset.handle266=p.handle;
    direct266.attach(line,p.handle);
  }
  filter347();
}
const direct266=friendMessages266({
  onCounts:updateMessages266,
  block:handle=>call("block",{name:handle}),
  refreshFriends:()=>{activity.refresh();if(view==="circle")friends()}
});
// Welcome delivery is part of profile creation. This client can only read its own.
const welcome = add(friendsRoot, "details", "", "welcome111");
welcome.hidden = true;
const link = document.createElement("button");
link.id = "welcomeLink111";
link.type = "button";
link.hidden = true;
el("customNotice119").before(link);
let openingWelcome = false, mailVersion = 0;
let verifyWelcome = window.academyViews?.firstVisit === true;
const issue = document.createElement("div");
issue.id="welcomeIssue221";
issue.hidden=true;
issue.setAttribute("role","status");
el("home").prepend(issue);
function missingWelcome(){
  if(!verifyWelcome || !signedIn())return;
  issue.replaceChildren("Your profile is ready. We couldn’t confirm Eqqo’s friend connection and welcome message. ");
  button(issue,"Check again",()=>{
    issue.hidden=true;
    loadWelcome();
  });
  button(issue,"Contact support",()=>window.openSupport291());
  issue.hidden=false;
}
link.onclick = () => {
  openingWelcome = true;
  page("circle");
};
function clearWelcome() {
  mailVersion++;
  welcome.hidden = link.hidden = true;
  welcome.replaceChildren();
  link.replaceChildren();
}
async function loadWelcome(inFriends = false) {
  if (!signedIn()) return;
  const ticket = ++mailVersion;
  try {
    const message = await rpc("academy_welcome111", {mark_read:false});
    if (ticket !== mailVersion || !signedIn()) return;
    if (!message?.sender || !message.body) {
      clearWelcome();
      missingWelcome();
      return;
    }
    verifyWelcome=false;
    issue.hidden=true;
    link.hidden = !message.unread;
    link.textContent = "New message from " + message.sender;
    if (!inFriends || view !== "circle") return;
    welcome.replaceChildren();
    const summary = add(welcome, "summary", "Message from " + message.sender);
    const date = new Date(message.sent);
    if (Number.isFinite(date.getTime())) {
      const time = add(summary,"time",date.toLocaleDateString(undefined,{month:"short",day:"numeric"}));
      time.dateTime = date.toISOString();
    }
    add(welcome, "p", message.body.replace(/Grandmaster\s+Academy/g,"GM Academy"));
    add(welcome, "small", "Private · Automatic welcome from the founder");
    button(welcome,"Contact support",()=>window.openSupport291());
    welcome.open = message.unread || openingWelcome;
    openingWelcome = false;
    welcome.hidden = false;
    if (message.unread && welcome.open && !document.hidden) {
      await rpc("academy_welcome111", {mark_read:true});
      if (ticket === mailVersion) link.hidden = true;
    }
  } catch {
    if(ticket===mailVersion)missingWelcome();
    // A delayed welcome must never prevent access to Friends or the rest of Home.
    if (ticket === mailVersion && inFriends && !link.hidden) {
      welcome.replaceChildren();
      add(welcome, "summary", "Welcome message unavailable");
      button(welcome, "Retry", () => loadWelcome(true));
      welcome.open = true;
      welcome.hidden = false;
    }
  }
}
window.addEventListener("academyReady", () => loadWelcome(view === "circle"));
window.addEventListener("online", () => loadWelcome(view === "circle"));
window.addEventListener("friendBlocked112",()=>{
  if(view==="circle")friends();
  else loadWelcome();
});
const cards = add(friendsRoot, "div", "", "panel stack66 friends266");
friendsRoot.querySelector("h2").after(cards);
// Keep structured game invitations separate from private text messages.
async function loadDuels265(root,ticket){
  const current=()=>ticket===version && signedIn() && root.isConnected && view==="circle" && !window.inMatch;
  try{
    const data=await rpc("academy_chat113",{op:"duels",payload:{}});
    if(!current())return;
    if(!Array.isArray(data?.items))throw Error();
    const items=data.items.filter(item=>typeof item?.handle==="string" && typeof item.mine==="boolean" && typeof item.id==="string");
    if(!items.length)return;
    const list=add(root,"details");
    add(list,"summary","Recent puzzle duels ("+items.length+")");
    for(const item of items){
      const label=(item.mine?"Sent to ":"From ")+item.handle;
      button(list,label+" · Open duel",()=>{if(current())return openDuel265(item.handle,item.id)});
    }
    root.hidden=false;
  }catch{
    if(!current())return;
    add(root,"small","Puzzle duels are unavailable. Refresh to try again.");
    root.hidden=false;
  }
}
async function friends() {
  const ticket = ++version;
  filter347=()=>{};
  if (!signedIn()) {
    cards.replaceChildren();
    account(cards);
    return;
  }
  welcome.hidden = true;
  loadWelcome(true);
  cards.textContent = "Loading friends…";
  try {
    const data = await call("friends");
    if (ticket !== version) return;
    cards.replaceChildren();
    const header = row(cards);
    add(header, "strong", "Friends & messages");
    if(!data.items.some(p=>p.friend&&!p.blocked))
      button(header, "Find players", () => page("players"), "primary");
    button(header, "Refresh", friends);
    const options=document.createElement("details");
    options.className="settings266";
    add(options,"summary","Status & alerts");
    const check = add(options, "label"),
      visible = add(check, "input");
    visible.type = "checkbox";
    visible.checked = data.visible;
    check.append(data.listed ? "Show my online and queue status to all named players" : "Show my online and queue status to mutual friends");
    button(options, "Alerts & privacy", () => activity.open(true));
    add(
      cards,
      "small",
      "Message mutual friends here. To connect, follow a player and have them follow you back.",
    );
    const invites = add(cards,"section","","invites265");
    invites.hidden=true;
    if(data.items.some(p=>p.friend))loadDuels265(invites,ticket);
    const note = add(cards, "small");
    visible.onchange = async () => {
      visible.disabled = true;
      try {
        await call(visible.checked ? "visible" : "hidden");
        note.textContent = "Preference saved.";
        check.lastChild.textContent = "Show my online and queue status to mutual friends";
        activity.refresh();
      } catch {
        visible.checked = !visible.checked;
        note.textContent = "Unable to update. Try again.";
      } finally {
        visible.disabled = false;
      }
    };
    const friends266=data.items.filter(p=>p.friend&&!p.blocked);
    const extra=add(cards,"section","","extra266");
    extra.hidden=true;
    const roster=add(cards,"div","","roster266");
    if(friends266.length){
      const find=add(roster,"input");
      find.type="search";find.placeholder="Search friends";find.setAttribute("aria-label","Search friends");
      const filters=add(roster,"div","","filters347");
      filters.setAttribute("role","group");
      filters.setAttribute("aria-label","Show friends");
      const choices=["All","Online","Unread"];
      let selected="All";
      const tabs=choices.map(name=>button(filters,name,()=>{selected=name;filter347()}));
      const empty=add(roster,"small","No matching friends.");
      empty.setAttribute("role","status");
      empty.hidden=true;
      find.oninput=filter347=()=>{
        const overflow=extra.querySelectorAll("[data-handle266]");
        const counts=[friends266.length+overflow.length,friends266.filter(p=>p.online).length,
          friends266.filter(p=>counts266.get(p.handle)?.unread>0).length+overflow.length];
        tabs.forEach((tab,i)=>{
          tab.textContent=choices[i]+" · "+counts[i];
          tab.setAttribute("aria-pressed",String(selected===choices[i]));
        });
        const query=find.value.trim().toLowerCase();
        let shown=0;
        for(const item of cards.querySelectorAll("[data-handle266]")){
          const handle=item.dataset.handle266;
          item.hidden=!handle.toLowerCase().includes(query) ||
            (selected==="Online" && item.dataset.online347!=="yes") ||
            (selected==="Unread" && !counts266.get(handle)?.unread);
          if(!item.hidden)shown++;
        }
        extra.hidden=![...overflow].some(item=>!item.hidden);
        empty.hidden=shown>0;
      };
    }
    if (!data.items.length)
      add(
        cards,
        "p",
        "No connections yet. Open a player profile to follow someone.",
      );
    for (const [name, check] of [
      ["Friends", (x) => x.friend && !x.blocked],
      ["Following", (x) => x.following && !x.friend],
      ["Followers", (x) => x.follows && !x.friend],
      ["Blocked", (x) => x.blocked],
    ]) {
      const list = data.items.filter(check);
      if(name==="Friends")list.sort((a,b)=>Number(!!b.online)-Number(!!a.online));
      if (!list.length) continue;
      const parent=name==="Friends"?roster:cards;
      add(parent, "h3", name+" · "+list.length);
      for (const p of list) {
        const r = row(parent);
        button(r, p.handle + (p.online ? " · Online" : ""), () =>
          p.blocked?window.openAcademyPlayer(p.handle):profile113(p.handle),
        );
        let actions=r;
        if(p.friend&&!p.blocked){
          r.dataset.handle266=p.handle;
          r.dataset.online347=p.online?"yes":"no";
          r.classList.add("friend266");
          r.firstElementChild.classList.add("handle266");
          direct266.attach(r,p.handle);
          const extra=add(r,"details","","actions266");
          const summary=add(extra,"summary","•••");
          summary.setAttribute("aria-label","More actions for "+p.handle);
          actions=add(extra,"div");
          const play=button(r,"Challenge",()=>challenge112(p.handle),"play347");
          play.setAttribute("aria-label","Challenge "+p.handle);
          button(actions,"Watch public game",async()=>{
            const person=await rpc("academy_chat113",{op:"person",payload:{handle:p.handle}});
            if(ticket!==version||view!=="circle"||!r.isConnected||window.inMatch)return;
            if(person?.handle?.toLowerCase()!==p.handle.toLowerCase()||
               person.status!=="playing"||!spectate113(person.game)){
              throw Error("No public game to watch right now.");
            }
          });
          button(actions,"Puzzle duel",async()=>{
            if(await createDuel113(p.handle) && ticket===version && view==="circle")await friends();
          });
        }
        const op = p.blocked ? "unblock" : p.following ? "unfollow" : "follow";
        button(
          actions,
          p.blocked ? "Unblock" : p.following ? "Unfollow" : "Follow back",
          async () => {
            if(p.friend && op==="unfollow" && !confirm("Unfollow "+p.handle+"? This clears shared puzzle invitations and direct messages for both players."))return;
            await call(op, { name: p.handle });
            activity.refresh();
            await friends();
          },
        );
      }
    }
    cards.append(options);
    updateMessages266(counts266);
  } catch (e) {
    if (ticket === version) {
      cards.replaceChildren();
      add(cards, "p", e.message);
      if (e.message.includes("player name")) account(cards);
      button(cards, "Retry", friends);
    }
  }
}
window.addEventListener(
  "friendProfile66",
  async ({ detail: { handle, head } }) => {
    if (!signedIn()) return;
    const ticket = authRev;
    const root = add(head, "div");
    async function load() {
      const data = await call("friends");
      if (ticket !== authRev || !head.isConnected || data.me === handle) return;
      root.replaceChildren();
      const rel = data.items.find((n) => n.handle === handle),
        r = row(root);
      const action = (text, task) =>
        button(r, text, async () => {
          if(rel?.friend && task==="unfollow" && !confirm("Unfollow "+handle+"? This clears shared puzzle invitations and direct messages for both players."))return;
          await call(task, { name: handle });
          if(view==="circle")friends();else loadWelcome();
          activity.refresh();
          await load();
        });
      if (rel?.blocked) action("Unblock", "unblock");
      else {
        action(
          rel?.following ? "Unfollow" : "Follow",
          rel?.following ? "unfollow" : "follow",
        );
        button(r, "Block", async () => {
          if (
            confirm(
              "Block " +
                handle +
                "? This removes follows, clears direct messages for both players and prevents private invitations. Public matches can still pair you.",
            )
          ) {
            await call("block", { name: handle });
            activity.refresh();
            await load();
          }
        });
      }
      const report = add(root, "details");
      add(report, "summary", "Report player");
      const message = add(report, "textarea");
      message.rows = 4;
      message.maxLength = 700;
      message.placeholder = "Describe the issue without personal details.";
      message.setAttribute("aria-label", "Reason for report");
      const nonce = crypto.randomUUID();
      button(report, "Send to support", async () => {
        if (message.value.trim().length < 5)
          throw Error("Add a little more detail.");
        await call("report", {
          name: handle,
          body: message.value.trim(),
          nonce,
        });
        report.replaceChildren();
        add(report, "summary", "Report sent · See My requests in Support");
      });
    }
    try {
      await load();
    } catch {
      if (ticket === authRev && head.isConnected)
        button(root, "Friends", () => page("circle"));
    }
  },
);
let hasDailyTurn = false;
const alertButton = button(el("dashboard62") || el("home"), "", () =>
  hasDailyTurn ? window.lobby85.openNotification() : page("online"),
);
alertButton.id = "turnAlert66";
el("times232").before(alertButton);
alertButton.hidden = true;
alertButton.setAttribute("aria-live", "polite");
const playNav = document.querySelector('[data-destination="online"]');
function alerts(turns, invites) {
  hasDailyTurn = turns > 0;
  alertButton.hidden = !turns && !invites;
  alertButton.textContent =
    [
      turns
        ? "Your move · " + turns + " Daily game" + (turns === 1 ? "" : "s")
        : "",
      invites ? invites + " new invitation" + (invites === 1 ? "" : "s") : "",
    ]
      .filter(Boolean)
      .join(" · ") + " →";
  playNav?.classList.toggle("turn66", !!turns || !!invites);
  playNav?.setAttribute(
    "aria-label",
    alertButton.hidden ? "Play" : "Play · " + alertButton.textContent,
  );
}
const activity = setupActivity({call, signedIn, prepareSearch, alerts, onScope: () => {
  if (view === "circle") friends();
}});
const panel = add(el("sharing"), "div", "", "controls");
let invitation = "",
  recipient = "";
function reserved(name) {
  recipient = name;
  el("shareUrl").parentElement.hidden = true;
  el("copyInvite").parentElement.hidden = true;
  el("invitePrivacy").textContent =
    "Only " + name + " can join this invitation.";
  el("gameStatus").textContent = "Challenge sent to " + name;
  panel.replaceChildren();
}
function clearInvite() {
  invitation = recipient = "";
  panel.replaceChildren();
  el("shareUrl").parentElement.hidden = false;
  el("copyInvite").parentElement.hidden = false;
}
window.addEventListener("waiting66", async ({ detail: g }) => {
  if (g.kind !== "friend" || g.invited || !signedIn()) {
    clearInvite();
    return;
  }
  if (invitation === g.id) {
    if (recipient) reserved(recipient);
    return;
  }
  clearInvite();
  invitation = g.id;
  const ticket = authRev;
  try {
    const data = await call("friends", { id: g.id });
    if (ticket !== authRev || invitation !== g.id) return;
    if (data.reserved) {
      reserved(data.reserved);
      return;
    }
    const mutual = data.items.filter((x) => x.friend);
    if (!mutual.length) return;
    const list = add(panel, "select");
    list.setAttribute("aria-label", "Choose friend");
    for (const p of mutual)
      list.add(new Option(p.handle + (p.online ? " · Online" : ""), p.handle));
    button(panel, "Invite only this friend", async () => {
      const name = list.value;
      await call("invite_friend", { id: g.id, name });
      if (invitation === g.id && ticket === authRev) reserved(name);
    });
  } catch {
    if (invitation === g.id) invitation = "";
  }
});
window.addEventListener("visit", ({ detail }) => {
  view = detail;
  version++;
  if (detail !== "circle") openingWelcome = false;
  if (detail !== "online") clearInvite();
  if (detail === "circle") friends();
  if (detail === "home") activity.refresh();
});
window.addEventListener("identityChanged", () => {
  verifyWelcome=false;
  issue.hidden=true;
  authRev++;
  version++;
  clearWelcome();
  openingWelcome = false;
  if (view !== "circle") loadWelcome();
  alerts(0, 0);
  activity.reset();
  clearInvite();
  cards.replaceChildren();
  if (view === "circle") friends();
});
