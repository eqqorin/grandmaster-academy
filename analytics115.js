import { initSignals125 } from "./signals125.js?v=125";
import { startHealth123, mountHealth123 } from "./health123.js?v=123";
const health=(op,payload)=>rpc("academy_health123",{op,payload});
let syncHealth;
import { rpc } from "./gallery.js?v=123";
import { signedIn } from "./account.js?v=123";

const preference = "gm-analytics115-off";
const features = new Map([
  ["online","Play online"],["match","Online games"],["practice","Practice arena"],
  ["puzzles","Puzzle boards"],["daily","Your Daily Three"],["rush","Puzzle Rush"],
  ["lessons","Lessons"],["openings","Opening drills"],["youtube","Daily Sprint"],
  ["friends","Friends"],["watch","Live Games"],["review","Game review"],
  ["chat","Chat sends"],["weekly","Weekly events"],["referrals","Referrals"],["rewards","Rewards"]
]);
const screens = new Map([
  ["online","online"],["circle","friends"],["watch","watch"],["gameReview","review"],
  ...["lab","tactics","dailyThree","rush","double97"].map(id=>[id,"puzzlelist"]),
  ...["library","train","road","study","coach","paths","endings"].map(id=>[id,"training"]),
  ["arena","playmenu"]
]);
const boards = new Map([
  ["aboard","practice"],["board67","daily"],["rushBoard","rush"],["tboard","puzzles"],
  ["ctboard","openings"],["board","openings"],["duelBoard113","puzzles"],
  ["queueBoard99","puzzles"],["phBoard99","puzzles"],["raceBoard99","puzzles"]
]);
const growth = new Set(["weekly","referrals","rewards"]);
const request = (op,payload) => rpc("academy_retention125",{op,payload});
const sessionCodes = new Map([["puzzlelist","Puzzle selection"],["training","Learning menu"],
  ["playmenu","Practice menu"],["completed","Completed"]]);
let sessionOpen, lastSent=0;
let initialized = false, ready = false, day, sent = new Set();
function add(parent,tag,cls,text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  if (tag === "button") el.type = "button";
  parent.append(el);
  return el;
}
function browserOptOut() {
  return navigator.globalPrivacyControl === true || ["1","yes"].includes(navigator.doNotTrack)
    || window.doNotTrack === "1";
}
function enabled() {
  if (browserOptOut()) return false;
  try { return localStorage.getItem(preference) !== "1"; } catch { return false; }
}
function track(code) {
  if (!ready || document.hidden || !signedIn() || !enabled() ||
      (code !== "active" && !features.has(code) && !sessionCodes.has(code))) return;
  if (sessionOpen===false && sessionCodes.has(code)) return;
  // The server supplies dates, group membership and session boundaries.
  const now=Date.now(), stamp=new Date(now).toISOString().slice(0,10);
  if (stamp!==day) { day=stamp; sent=new Set(); }
  if (sent.has(code) && !(sessionOpen && now-lastSent>=60000)) return;
  const pending=sent;
  pending.add(code);
  lastSent=now;
  request("track",{feature:code}).then(data=>{
    if (pending===sent && sessionOpen!==false) sessionOpen=data?.open===true;
  }).catch(()=>{pending.delete(code);});
}
function input125() {
  // No timer or idle beacons. Only an actual interaction can extend a visit.
  if (Date.now()-lastSent>=60000) track("active");
}
function privacy() {
  const parent = document.getElementById("exportData")?.closest("details");
  if (!parent || document.getElementById("allowAnalytics115")) return;
  const box = add(parent,"div","privacyAnalytics115");
  parent.querySelector("summary")?.after(box);
  const label = add(box,"label");
  const check = add(label,"input");
  check.type = "checkbox";
  check.id = "allowAnalytics115";
  check.setAttribute("aria-describedby","usageNote115");
  label.append("Allow usage analytics on this device");
  const note = add(box,"small");
  note.id = "usageNote115";
  function sync() {
    check.checked = enabled();
    check.disabled = browserOptOut();
    note.textContent = check.disabled
      ? "Your browser has turned off usage analytics."
      : "For up to 90 days we keep daily feature counts and a first-visit summary with the furthest step, activity category and last active time. Reports group players by beta enrollment. Error counts and performance timings are grouped by minute for seven days. Analytics excludes moves, message content and error text.";
  }
  sync();
  window.addEventListener("storage",sync);
  check.onchange = () => {
    try {
      if (check.checked) localStorage.removeItem(preference);
      else localStorage.setItem(preference,"1");
      sync();
      syncHealth();
      if (check.checked) track("active");
    } catch {
      check.checked = enabled();
      note.textContent = "Your browser could not save this preference.";
    }
  };
}

export function initAnalytics115() {
  if (initialized) return;
  initialized = true;
  initSignals125(track);
  document.addEventListener("pointerdown",input125,{passive:true});
  document.addEventListener("keydown",input125);
  syncHealth=startHealth123(()=>signedIn()&&enabled(),health);
  privacy();
  window.addEventListener("academyReady",() => {
    ready = true;
    privacy();
    track("active");
    // A shared link can route the app before academyReady fires.
    for (const [id,code] of screens) {
      const page = document.getElementById(id);
      if (page && !page.hidden && !page.classList.contains("hidden")) track(code);
    }
    if (window.inMatch) track("match");
  },{once:true});
  window.addEventListener("identityChanged",() => { ready = false; sent = new Set(); sessionOpen=undefined; lastSent=0; });
  document.addEventListener("visibilitychange",() => track("active"));
  window.addEventListener("online",() => track("active"));
  window.addEventListener("growth115",e => { if (growth.has(e.detail)) track(e.detail); });
  window.addEventListener("visit",e => track(screens.get(e.detail) || "active"));
  window.addEventListener("liveStart",() => track("match"));
  window.addEventListener("lessonStep85",() => track("lessons"));
  document.addEventListener("submit",e => {
    if (e.target.matches("#write96,#chatCompose,#messages112 form")) track("chat");
  },true);
  // Board selection is a signal of starting practice, not a completed move.
  // Never read the square, a position, the message body or a player's name.
  document.addEventListener("click",e => {
    const board = e.target.closest?.(".board,#queueBoard99,#phBoard99,#raceBoard99");
    if (!board) return;
    if (board.id === "studyBoard") {
      track(document.getElementById("lessonIndex83")?.hidden === false ? "lessons" : "puzzles");
    } else if (board.matches("#yt106 .yt-board") && e.target.closest("button")) {
      track("youtube");
    } else if (boards.has(board.id)) {
      track(boards.get(board.id));
    }
  },true);
}

const num = n => n.toLocaleString();
const percent = (n,total) => total ? Math.round(100*n/total)+"%" : "—";
const date = iso => new Date(iso+"T00:00:00Z").toLocaleDateString(undefined,{
  timeZone:"UTC",month:"short",day:"numeric",year:"numeric"
});
function metric(parent,label,n) {
  const card = add(parent,"div","metric115");
  add(card,"span","",label);
  add(card,"strong","",num(n));
}
function row(parent,label,n,total) {
  const line = add(parent,"div","usageRow115");
  add(line,"span","",label);
  add(line,"strong","",num(n));
  add(line,"span","share115",percent(n,total));
  const bar = add(line,"progress");
  bar.max = total || 1;
  bar.value = n;
  bar.setAttribute("aria-hidden","true");
}
const groups125 = {
  all:["All players","Everyone with recorded activity, excluding admins and guests."],
  organic:["Organic","Players with no paid beta application on file."],
  beta:["Paid beta","Accepted testers, including those still awaiting payout."],
  applicants:["Applicants","Pending, declined or unselected applicants."]
};
function render(panel,data,group,days) {
  const range = data.from === data.to ? date(data.to) : date(data.from)+" – "+date(data.to);
  panel.replaceChildren();
  add(panel,"p","usageRange115",range+" UTC · "+groups125[group][1]);
  const numbers = add(panel,"div","usageStats115");
  metric(numbers,"Active players",data.active);
  metric(numbers,"Returning",data.returning);
  metric(numbers,"Active today",data.today);
  if (!data.active) {
    add(panel,"p","usageEmpty115","No recorded activity for this group and date range.");
  }
  const block=add(panel,"div","usageCard115 retention125");
  add(block,"h3","","Player retention");
  add(block,"p","","New profiles seen on signup day that returned on each exact day. Only finished UTC days count.");
  const retention=add(block,"div","usageRetention115");
  for (const d of [1,7,30]) {
    const eligible=data["eligible"+d], returned=data["back"+d];
    const box=add(retention,"div");
    add(box,"span","","Day "+d);
    add(box,"strong","",percent(returned,eligible));
    add(box,"small","",eligible ? num(returned)+" of "+num(eligible) : days<=d+1 ? "Widen range" : "Waiting");
  }
  if (days<=31) add(block,"p","","Choose Last 90 days to include profiles old enough for Day 30.");
  else if(!data.eligible30) add(block,"p","","Waiting means no tracked signup has had that full day yet.");
  const grid=add(panel,"div","usageGrid115");
  const left=add(grid,"div","usageCard115");
  add(left,"h3","","First session");
  const s=data.session, closed=s.home+s.browsed+s.started+s.completed;
  add(left,"p","",num(closed)+" ended · "+num(s.ongoing)+" in progress");
  if (closed) {
    row(left,"No activity selected",s.home,closed);
    row(left,"Browsed only",s.browsed,closed);
    row(left,"Started without finishing",s.started,closed);
    row(left,"Finished an activity",s.completed,closed);
    if (data.exits.length) {
      const breakdown=add(left,"details","usageDefinitions115 exits125");
      add(breakdown,"summary","","Where players stopped");
      add(breakdown,"p","","Last category at the furthest step reached before leaving.");
      for (const f of data.exits) {
        const line=add(breakdown,"div","exit125");
        add(line,"span","",features.get(f.code)||sessionCodes.get(f.code)||"Other");
        add(line,"strong","",num(f.players));
      }
    }
  } else {
    add(left,"p","usageHint125","First visits are recorded for new profiles from "+date(data.sessionFrom)+".");
  }
  add(left,"p","usageHint125","A session ends after 30 minutes without recorded activity.");
  const right=add(grid,"div","usageCard115");
  add(right,"h3","","On return visits");
  add(right,"p","","Distinct returning players who used each feature on a later UTC day.");
  if (!data.returnFeatures.length) add(right,"p","usageHint125","No return-day feature use recorded yet.");
  for (const f of data.returnFeatures) row(right,features.get(f.code)||"Other",f.players,data.returning);

  const all=add(panel,"details","usageDefinitions115");
  add(all,"summary","","Signup progress and all activity");
  const extra=add(all,"div","usageGrid115");
  const progress=add(extra,"div","usageCard115");
  add(progress,"h3","","New player progress");
  if (data.new) {
    row(progress,"Seen on signup day",data.new,data.new);
    row(progress,"Played or trained",data.started,data.new);
    row(progress,"Returned after starting",data.back,data.new);
    add(progress,"p","","Started on signup day, then returned any later day in this range.");
  } else add(progress,"p","","No new profiles recorded on signup day.");
  const popular=add(extra,"div","usageCard115");
  add(popular,"h3","","Most used features");
  add(popular,"p","","Share of all active players.");
  if (!data.features.length) add(popular,"p","usageHint125","No recorded feature use.");
  for (const f of data.features) row(popular,features.get(f.code)||"Other",f.players,data.active);

  const notes=add(panel,"details","usageDefinitions115");
  add(notes,"summary","","How these numbers work");
  add(notes,"p","","The date range selects profile creation dates for retention and first sessions, and activity dates for feature use. Today is still in progress. A return requires a recorded visit on an earlier UTC day within the 90-day history.");
  add(notes,"p","","Organic means no beta application on file. Paid beta includes all accepted testers, whether paid yet or not. Other applicants are separate. Current enrollment applies to the entire period. This is not a traffic source report.");
  add(notes,"p","","First sessions start with activity recorded within 30 minutes of profile creation on signup day. Each ended session counts once at its furthest step. Finishing includes solving a puzzle, completing an exercise or finishing a game. Leaving a session does not mean the player quit permanently.");
  add(notes,"p","","Board interactions, lessons and games count as starts. Other features count screen visits or chat send attempts. Guests and admins are excluded. Privacy settings, offline use and older apps can leave gaps.");
}

export function mountAnalytics115(root) {
  if (!root.isConnected) return;
  const panel = document.createElement("div");
  panel.className = "analytics115";
  root.replaceChildren(panel);
  mountHealth123(panel,health,add);
  const controls = add(panel,"div","usageControls115");
  const label = add(controls,"label","","Date range");
  const select = add(add(label,"span","rangeSelect115"),"select");
  for (const days of [1,7,30,90]) {
    add(select,"option","",days === 1 ? "Today" : "Last "+days+" days").value = days;
  }
  select.value = "90";
  const groupLabel = add(controls,"label","","Player group");
  const group = add(add(groupLabel,"span","rangeSelect115"),"select");
  for (const [key,[title]] of Object.entries(groups125)) add(group,"option","",title).value=key;
  const refresh = add(controls,"button","","Refresh");
  const note = add(panel,"p","usageStatus115");
  note.setAttribute("role","status");
  const results = add(panel,"div","usageResults115");
  let generation = 0;
  async function load() {
    const id = ++generation;
    const current = () => id === generation && root.isConnected && panel.parentNode === root;
    results.replaceChildren();
    note.textContent = "Loading player activity…";
    refresh.disabled = true;
    try {
      const data = await request("report",{days:Number(select.value),group:group.value});
      if (!current()) return;
      if (!Number.isInteger(data?.active) || !Array.isArray(data.features)) throw Error();
      render(results,data,group.value,Number(select.value));
      note.textContent = "";
    } catch {
      if (!current()) return;
      results.replaceChildren();
      note.textContent = "Analytics unavailable. Check your admin sign-in and connection, then refresh.";
    } finally {
      if (current()) refresh.disabled = false;
    }
  }
  select.onchange = group.onchange = refresh.onclick = load;
  return load();
}
