import { startHealth123, mountHealth123 } from "./health123.js?v=123";
const health=(op,payload)=>rpc("academy_health123",{op,payload});
let syncHealth;
import { rpc } from "./gallery.js?v=122";
import { signedIn } from "./account.js?v=122";

const preference = "gm-analytics115-off";
const features = new Map([
  ["online","Play online"],["match","Online games"],["practice","Practice arena"],
  ["puzzles","Puzzle boards"],["daily","Your Daily Three"],["rush","Puzzle Rush"],
  ["lessons","Lessons"],["openings","Opening drills"],["youtube","YouTube challenges"],
  ["friends","Friends"],["watch","Live Games"],["review","Game review"],
  ["chat","Chat sends"],["weekly","Weekly events"],["referrals","Referrals"],["rewards","Rewards"]
]);
const screens = new Map([
  ["online","online"],["circle","friends"],["watch","watch"],["gameReview","review"]
]);
const boards = new Map([
  ["aboard","practice"],["board67","daily"],["rushBoard","rush"],["tboard","puzzles"],
  ["ctboard","openings"],["board","openings"],["duelBoard113","puzzles"]
]);
const growth = new Set(["weekly","referrals","rewards"]);
const request = (op,payload) => rpc("academy_analytics115",{op,payload});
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
      (code !== "active" && !features.has(code))) return;
  // UTC here suppresses duplicates only. The database supplies the actual date.
  const stamp = new Date().toISOString().slice(0,10);
  if (stamp !== day) { day = stamp; sent = new Set(); }
  if (sent.has(code)) return;
  const pending = sent;
  pending.add(code);
  request("track",{feature:code}).catch(() => pending.delete(code));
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
      : "We count feature use once per profile per UTC day for up to 90 days. We also group error counts and performance timings by minute for seven days. No moves, messages or error text are collected.";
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
  window.addEventListener("identityChanged",() => { ready = false; sent = new Set(); });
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
    const board = e.target.closest?.(".board");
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
function render(panel,data) {
  const range = data.from === data.to ? date(data.to) : date(data.from)+" – "+date(data.to);
  panel.replaceChildren();
  add(panel,"p","usageRange115",range+" UTC · Today is still in progress.");
  const numbers = add(panel,"div","usageStats115");
  metric(numbers,"Active players",data.active);
  metric(numbers,"Returning",data.returning);
  metric(numbers,"Active today",data.today);
  add(panel,"p","usageNote115","Returning players were active in this range and on an earlier UTC day in the last 90 days.");
  if (!data.active) {
    add(panel,"p","usageEmpty115","No recorded player activity in this range. Data begins when analytics launches. Guest and admin activity is excluded.");
    return;
  }

  const grid = add(panel,"div","usageGrid115");
  const left = add(grid,"div","usageCard115");
  add(left,"h3","","New player progress");
  if (data.new) {
    row(left,"New profiles seen",data.new,data.new);
    row(left,"Played or trained",data.started,data.new);
    row(left,"Returned after starting",data.back,data.new);
    const missed = data.new-data.started;
    add(left,"p","usageNote115",num(missed)+(missed === 1 ? " player has" : " players have")+
      " no recorded game or training on the signup date. Returns count any later day in this range.");
  } else {
    add(left,"p","usageNote115","No new profiles were seen on their creation day in this range.");
  }
  add(left,"h3","","Retention");
  const retention = add(left,"div","usageRetention115");
  for (const d of [1,7]) {
    const eligible = data["eligible"+d], returned = data["back"+d];
    const box = add(retention,"div");
    add(box,"span","","Day "+d);
    add(box,"strong","",percent(returned,eligible));
    add(box,"small","",eligible ? num(returned)+" of "+num(eligible) : "Waiting for data");
  }
  add(left,"p","usageNote115","Players who returned exactly 1 or 7 days after creating a profile. Only complete follow-up days count.");

  const right = add(grid,"div","usageCard115");
  add(right,"h3","","Most used features");
  add(right,"p","usageNote115","Distinct players and share of all active players in this range.");
  if (!data.features.length) add(right,"p","usageNote115","No feature use recorded yet.");
  for (const f of data.features) row(right,features.get(f.code) || "Other",f.players,data.active);

  const notes = add(panel,"details","usageDefinitions115");
  add(notes,"summary","","How these numbers work");
  add(notes,"p","","Activity includes a signed-in app visit or a tracked feature. Guests and administrators are excluded. Offline use, older app versions and privacy preferences can leave gaps.");
  add(notes,"p","","New player progress starts with profiles seen on their creation date. The next step counts starting or resuming a live match or lesson, or interacting with a practice, puzzle or opening board that day. The last step counts those players seen on a later date. Recent players have had less time to return.");
  add(notes,"p","","Play online, Friends, Live Games, Game review, Weekly events, Referrals and Rewards count screen visits. Chat counts send attempts. No messages, moves or personal details appear in this report.");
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
  select.value = "30";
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
      const data = await request("report",{days:Number(select.value)});
      if (!current()) return;
      if (!Number.isInteger(data?.active) || !Array.isArray(data.features)) throw Error();
      render(results,data);
      note.textContent = "";
    } catch {
      if (!current()) return;
      results.replaceChildren();
      note.textContent = "Analytics unavailable. Check your admin sign-in and connection, then refresh.";
    } finally {
      if (current()) refresh.disabled = false;
    }
  }
  select.onchange = refresh.onclick = load;
  return load();
}
