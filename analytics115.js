import { initSignals125, usage125, preference, browserOptOut, enabled } from "./signals125.js?v=125";
import { startHealth123 } from "./health123.js?v=123";
const health=(op,payload)=>rpc("academy_health123",{op,payload});
let syncHealth;
import { rpc } from "./gallery.js?v=123";
import { signedIn } from "./account.js?v=123";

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
  track=usage125(request, code=>ready && signedIn() &&
    (code==="active" || features.has(code) || sessionCodes.has(code)));
  initSignals125(track);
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
    if (document.getElementById("yt106")?.open) track("puzzlelist");
    if (window.inMatch) track("match");
  },{once:true});
  window.addEventListener("identityChanged",() => { ready = false; });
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

export {features,sessionCodes,request,health,add};
