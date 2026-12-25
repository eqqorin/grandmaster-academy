import { initSignals125, usage125, preference, browserOptOut, enabled } from "./signals125.js?v=125";
import { startHealth123, mountHealth123 } from "./health123.js?v=123";
const health=(op,payload)=>rpc("academy_health123",{op,payload});
import {captureVitals,mountVitals} from './vitals282.mjs';
const vitals=(op,payload)=>rpc('academy_vitals282',{op,payload});
let syncHealth;
import { rpc } from "./gallery.js?v=123";
import { signedIn } from "./account.js?v=220";

const features = new Map([
  ["online","Play online"],["match","Online games"],["practice","Practice arena"],
  ["puzzles","Puzzle boards"],["daily","Your Daily Three"],["rush","Academy Tactics Trial"],
  ["lessons","Lessons"],["openings","Opening drills"],["youtube","Daily Sprint"],
  ["friends","Friends"],["watch","Live Games"],["review","Game review"],
  ["chat","Chat sends"],["weekly","Weekly events"],["referrals","Referrals"],["rewards","Rewards"]
]);
const screens = new Map([
  ["online","online"],["circle","friends"],["watch","watch"],["gameReview","review"],["second97","review"],
  ...["lab","dailyThree","rush","double97"].map(id=>[id,"puzzlelist"]),
  ...["library","train","road","study","coach","paths","endings","catalog","catalogtrain","course"].map(id=>[id,"training"]),
  ["arena","playmenu"]
]);
const boards = new Map([
  ["readerBoard","lessons"],["aboard","practice"],["board67","daily"],["rushBoard","rush"],
  ["ctboard","openings"],["board","openings"],["duelBoard113","puzzles"],
  ["queueBoard99","puzzles"],["phBoard99","puzzles"],["raceBoard99","puzzles"]
]);
const growth = new Set(["weekly","referrals","rewards"]);
const request = (op,payload) => rpc("academy_retention125",{op,payload});
const sessionCodes = new Map([["puzzlelist","Puzzle selection"],["training","Learning menu"],
  ["playmenu","Practice menu"],["completed","Completed"]]);
let initialized = false, ready = false, track;
function add(parent,tag,cls,text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  if (tag === "button") el.type = "button";
  parent.append(el);
  return el;
}
function privacy() {
  const parent = (globalThis.academyViews ?? document).getElementById("exportData")?.closest("details");
  if (!parent || (globalThis.academyViews ?? document).getElementById("allowAnalytics115")) return;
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
      : "For up to 90 days we keep daily feature counts and a first-visit summary with the furthest step, activity category and last active time. Reports group players by past paid testing participation. Error counts and performance timings are grouped by minute for seven days. Daily counts of page speed, responsiveness and layout stability by screen size are kept for up to 90 days. Analytics excludes moves, message content and error text.";
  }
  sync();
  window.addEventListener("storage",sync);
  check.onchange = () => {
    try {
      if (check.checked) localStorage.removeItem(preference);
      else localStorage.setItem(preference,"1");
      sync();
      syncHealth();
      if(!enabled())window.dispatchEvent(new Event('stopVitals282'));
      if (check.checked) track("active");
      if(!enabled()&&signedIn()&&window.academyLocalProfile&&!window.inMatch){
        rpc("academy_retention265",{op:"leave",args:{owner:window.academyLocalProfile}}).catch(()=>{
          note.textContent="Analytics are off on this device. Reconnect and open My Coach to confirm your account preference.";
        });
      }
      window.dispatchEvent(new Event("analyticsChanged265"));
    } catch {
      check.checked = enabled();
      note.textContent = "Your browser could not save this preference.";
    }
  };
}

export function initAnalytics115() {
  if (initialized) return;
  initialized = true;
  track=usage125(request, code=>ready && signedIn() &&
    (code==="active" || features.has(code) || sessionCodes.has(code)));
  initSignals125(track);
  window.addEventListener('academyReady',()=>{
    const allowed=()=>signedIn()&&enabled();
    if(!allowed()||document.hidden)return;
    import('./assets/web-vitals282.mjs').then(lib=>captureVitals(allowed,vitals,lib)).catch(()=>{});
  },{once:true});
  syncHealth=startHealth123(()=>signedIn()&&enabled(),health);
  privacy();
  window.addEventListener("academyReady",() => {
    ready = true;
    privacy();
    track("active");
    // A shared link can route the app before academyReady fires.
    for (const [id,code] of screens) {
      const page = (globalThis.academyViews ?? document).getElementById(id);
      if (page && !page.hidden && !page.classList.contains("hidden")) track(code);
    }
    if ((globalThis.academyViews ?? document).getElementById("yt106")?.open) track("puzzlelist");
    if (window.inMatch) track("match");
  },{once:true});
  window.addEventListener("identityChanged",() => { ready = false; });
  window.addEventListener("growth115",e => { if (growth.has(e.detail)) track(e.detail); });
  window.addEventListener("visit",e => track(screens.get(e.detail) || "active"));
  window.addEventListener("liveStart",() => track("match"));
  window.addEventListener("lessonStep85",() => track("lessons"));
  document.addEventListener("submit",e => {
    if (e.target.matches("#chatCompose")) track("chat");
  },true);
  // Board selection is a signal of starting practice, not a completed move.
  // Never read the square, a position, the message body or a player's name.
  document.addEventListener("click",e => {
    const board = e.target.closest?.(".board,#queueBoard99,#phBoard99,#raceBoard99");
    if (!board) return;
    if (board.id === "studyBoard") {
      track((globalThis.academyViews ?? document).getElementById("lessonIndex83")?.hidden === false ? "lessons" : "puzzles");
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
  organic:["Organic","Players with no paid testing application on file."],
  beta:["Paid testers","Accepted testers, including those still awaiting payout."],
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
        const label=add(line,"span");
        add(label,"span","",features.get(f.code)||sessionCodes.get(f.code)||"Other");
        add(label,"small","",f.stage===1?" · Browsed":" · Started");
        add(line,"strong","",num(f.players));
      }
    }
  } else {
    add(left,"p","usageHint125","First visits are recorded for new profiles from "+date(data.sessionFrom)+".");
  }
  add(left,"p","usageHint125","Sessions end after 30 minutes of inactivity. Tracking begins after profile setup.");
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
  add(notes,"p","","Organic means no paid testing application on file. Paid testers include all accepted testers, whether paid yet or not. Other applicants are separate. Current status applies to the entire period.");
  add(notes,"p","","First sessions start with activity recorded within 30 minutes of profile creation on signup day. Each ended session counts once at its furthest step. Finishing includes solving a puzzle, completing an exercise or finishing a game. Players may return later.");
  add(notes,"p","","Board interactions, lessons and games count as starts. Other features count screen visits or chat send attempts. Guests and admins are excluded. Privacy settings, offline use and older apps can leave gaps.");
}

export function mountAnalytics115(root) {
  if (!root.isConnected) return;
  const panel = document.createElement("div");
  panel.className = "analytics115";
  root.replaceChildren(panel);
  mountHealth123(panel,health,add);
  mountVitals(panel,vitals,add);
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
      void learningStats(results,group.value,current);
      if(group.value==="organic"||group.value==="all"){
        import("./engage265.js").then(m=>m.mountStudiesAdmin(results,current)).catch(()=>{
          if(current())add(results,"p","","Reconnect to view coaching studies.");
        });
      }
      if(group.value==="organic"||group.value==="all")void outcomes264(results,current);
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

async function learningStats(panel, group, current) {
  const card=add(panel,"section","usageCard115");
  card.style.overflowWrap="anywhere";
  add(card,"h3","","Weekly learning · "+groups125[group][0]);
  const status=add(card,"p","","Loading the last two complete seven-day periods…");
  status.setAttribute("role","status");
  try {
    const data=await rpc("academy_learning_stats",{player_group:group});
    if (!current() || !card.isConnected) return;
    const stats=data.current;
    if (!stats?.weeks?.[1]) throw Error();
    const [week,prior]=stats.weeks;
    const end=iso=>date(new Date(Date.parse(iso)-86400000).toISOString().slice(0,10));
    status.textContent="Seven days through "+end(week.e)+" UTC · independent of date range · updated "+new Date(stats.updated).toLocaleString();
    const tiles=add(card,"div","usageStats115");
    metric(tiles,"Returning learners",week.returning_count);
    metric(tiles,"Weekly learners",week.learners);
    metric(tiles,"Previous returning",prior.returning_count);
    add(card,"p","","A returning learner studied on at least two UTC days. Counts include synced reviews, graded puzzles and completed lessons with matching daily usage. Offline play and analytics settings can leave gaps.");
    const compare=(label,a,b,pa,pb)=>{
      const item=add(card,"div","usageRow115");
      add(item,"span","",label);
      add(item,"strong","",a+" / "+b);
      add(item,"span","share115",percent(a,b));
      const bar=add(item,"progress");
      bar.max=b||1; bar.value=a;
      bar.setAttribute("aria-label",label);
      if (pb!==undefined) add(card,"small","","Previous week · "+pa+" / "+pb+"  "+percent(pa,pb));
    };
    compare("Returning share",week.returning_count,week.learners,prior.returning_count,prior.learners);
    compare("Correct first tries",week.solved,week.graded,prior.solved,prior.graded);
    compare("Practice after review",week.followed,week.eligible,prior.followed,prior.eligible);
    compare("Active within 24h",stats.activated,stats.joins);
    add(card,"p","",week.lessons+" completed lessons · "+week.games+" game records · "+week.reviewed+" reviewers");
    add(card,"p","","Practice counts a graded puzzle within 48 hours of the first review in a week ending two days earlier. Activation counts tracked signup-day profiles with study or a finished game within 24 hours. Its window ends one day earlier. A dash means no eligible records.");
    if (Math.min(week.learners,prior.learners)<30)
      add(card,"p","","Too little activity to interpret a trend. Check tracking coverage before changing the training plan.");
    else {
      const delta=100*(week.returning_count/week.learners-prior.returning_count/prior.learners);
      add(card,"p","","Returning share changed by "+(delta>0?"+":"")+delta.toFixed(1)+" percentage points. Compare lesson difficulty and player mix before drawing conclusions.");
    }
    const history=add(card,"details");
    add(history,"summary","","Returning learners by week");
    for (const w of data.history||[]) add(history,"p","",end(w.e)+" · "+w.returning_count+" of "+w.learners+" · "+percent(w.returning_count,w.learners));
    const brief=data.brief;
    add(card,"h3","","Weekly AI insight · Organic");
    if (brief) {
      add(card,"small","","Through "+end(brief.ending)+" UTC");
      add(card,"p","",brief.observation);
      if (brief.hypothesis) add(card,"p","","Possible explanation · "+brief.hypothesis);
      add(card,"p","","Next check · "+brief.experiment);
    } else add(card,"p","","No current brief. Weekly reports use completed organic activity only.");
    add(card,"h3","","Video referrals · All visitors");
    add(card,"p","","Top 12 clips over 28 days. New profiles require a first recorded linked visit within seven days before signup. A browser can appear under several clips.");
    if (!data.videos?.length) add(card,"p","","No tagged visits recorded in this period.");
    for (const v of data.videos||[]) {
      const line=add(card,"p");
      add(line,"strong","",v.source+" · "+v.video);
      add(line,"br");
      add(line,"span","",v.browsers+" browsers · "+v.accounts+" linked accounts · "+v.signups+" new profiles");
    }
  } catch {
    if (current()) status.textContent="Weekly data unavailable. Check admin verification and refresh.";
  }
}

async function outcomes264(parent,current){
 const card=add(parent,"section","usageCard115 outcomes264");
 card.style.overflowWrap="anywhere";
 add(card,"h3","","Seven-day learning check · Organic");
 const status=add(card,"p","","Checking completed observation windows…");
 status.setAttribute("role","status");
 try{
  const r=await rpc("academy_outcomes264",{});
  if(!current()||!card.isConnected)return;
  if(typeof r?.suppressed!=="boolean")throw Error();
  status.textContent="First registrations from "+r.from+" through "+r.through+" UTC · 28 days with a full seven days of follow-up. Independent of date range.";
  if(r.suppressed){
   add(card,"p","","Waiting for enough eligible reviews. Results stay private until each required group has at least "+r.minimum+" learners.");
   return;
  }
  const metric=(label,n,d)=>{
   if(!Number.isSafeInteger(d)||!Number.isSafeInteger(n)||n<0||d<n||d<r.minimum)return;
   const row=add(card,"div","usageRow115");
   add(row,"span","",label);add(row,"strong","",n+" / "+d);add(row,"span","share115",percent(n,d));
   const p=add(row,"progress");p.max=d;p.value=n;p.setAttribute("aria-label",label);
  };
  metric("Applied without help",r.clean,r.eligible);
  metric("Position available",r.available,r.eligible);
  metric("Tried the position",r.attempted,r.eligible);
  metric("Clean among attempts",r.clean,r.attempted);
  metric("First review covered",r.covered,r.reviewers);
  add(card,"p","","Application counts a first try without a hint 48–168 hours after the first eligible review. Learners who never returned or had no available position remain in the total.");
  add(card,"p","","Coverage uses each player’s first registered review. A later review may be the first to match a skill. Counts require matching organic activity and analytics permission.");
 }catch{if(current())status.textContent="Learning check unavailable. Verify your admin sign-in and refresh."}
}
