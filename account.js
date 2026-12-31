import {activeGuest,claimMates,displayMedal,hasGuest,linkGuest,pendingMates} from './first-mate291.js';
import { fragment as loadFragment, prepareViews, verifyProfile, startAcademy, lockScreen, loginRoute } from "./members81.js?v=220";
import { ageScreen } from "./age131.js?v=132";
import { project, publishable } from "./config.js?v=warm1";
// The public login form never needs the chess library or opening editor.
let normalize;
function funnel240(step,token){
  import("./growth240.js").then(m=>m.log(step,token)).catch(()=>{});
}
// Warm only the existing member API origin. Browsers manage socket reuse.
if(window.academyLocalProfile&&window.academyLocalProfile!=="guest"&&navigator.onLine&&
   !document.hidden&&document.head?.querySelector&&!document.head.querySelector('link[data-academy-api]')){
  const hint=document.createElement('link');
  hint.rel='preconnect';
  hint.href=new URL(project).origin;
  hint.crossOrigin='anonymous';
  hint.setAttribute('data-academy-api','');
  document.head.append(hint);
}
const auth = await loadFragment("auth220.html");
window.publicLocale90?.bindAuth(auth);
if(window.academyLocalProfile !== "guest"){
  const status=document.createElement("main");
  status.id="checking220";
  status.append(auth.getElementById("cloudInfo"),auth.getElementById("retry81"));
  document.body.append(status);
}
const el = id => (window.academyViews ?? document).getElementById(id) ?? auth.getElementById(id);
const keys = [
  "gm-academy-v1",
  "gm-tactics-v3",
  "gm-daily-plan",
  "gm-catalog-progress",
  "gm-coach-v1",
  "gm-appearance",
  "gm-ui-mode",
  "gm-study",
  "gm-lines",
];
// Use the existing revision-checked backup. Never include credentials, match
// seats, pending moves or notification permissions. Local keys follow the
// current signed-in player, even when importing another device's backup.
const profileKeys85=()=>{
  const id=window.academyLocalProfile;
  const modes={visionWhite:"gm-vision78:"+id+":w",visionBlack:"gm-vision78:"+id+":b"};
  for(const mode of ["3","5","survival"])for(const phase of ["",":opening",":middle",":end"]){
    const name="rush200:"+mode+phase;
    modes[name]="gm84:"+id+":"+name;
  }
  return {...modes,daily246:"gm-three-v1:"+id,rush246:"gm-rush-v1",drills:"gm-drills66:"+id,patterns:"gm-coach80:"+id,...Object.fromEntries(
    ["reviews","played","session","memory85","ratings85","recoveries85","bookmark","dna97","double99","follow99","path264","habits264","plan124","journey123","tier141","safetyCount85","modeHistory279","cache",
      "goal","layout","depth","pv","assist","keys","motion"].map(k=>[k,"gm84:"+id+":"+k]))};
};
function snapshot(){
  const base=Object.fromEntries(
    keys.map((k) => [
      k,
      k === "gm-ui-mode"
        ? localStorage.getItem(k) || "dark"
        : JSON.parse(
            localStorage.getItem(k) || (k === "gm-lines" ? "[]" : "{}"),
          ),
    ]),
  );
  const extra={};
  for(const [name,key] of Object.entries(profileKeys85())){
    const value=JSON.parse(localStorage.getItem(key)||"null");
    if(value==null)continue;
    if(name==="drills" && !value.trained && !value.cards?.length && !value.curriculum142 && !value.weekly142 && !value.decision194 && !value.history141)continue;
    if(name.startsWith("rush200:") && (!Array.isArray(value)||value.length>10000||!value.length))continue;
    if(name==="cache"){
      // The engine cache is disposable. A saved game and its metrics survive
      // even when there is no space left in the cloud for its detailed lines.
      const room=850000-JSON.stringify({base,extra}).length*1.3;
      while(value.length && JSON.stringify(value).length>Math.min(room,250000))value.pop();
      if(!value.length)continue;
    }
    extra[name]=value;
  }
  if(Object.keys(extra).length)base.training85=extra;
  // Older Climb attempts stored the display title in the category field.
  // Repair only the parsed backup, never the device store or an unrelated theme.
  const attempts=base["gm-study"]?.tries;
  if (obj(attempts)) for (const [id,row] of Object.entries(attempts)) {
    if (/^(?:climb204-a[0-8]|unit(?:[0-9]|[1-3][0-9])|climb264-(?:king-route|rook-switch|knight-return|interposition|countercheck))$/.test(id) &&
        obj(row) && typeof row.theme==="string" && row.theme.length>0 && row.theme.length<=160 &&
        !/[<>\x00-\x1f]/.test(row.theme)) row.theme="courses";
  }
  return base;
}
const obj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function check(ok) {
  if (!ok) throw Error("Invalid or unsupported backup. No changes made.");
}
function validate(data) {
  check(obj(data));
  const raw = syncJSON(data);
  check(
    raw.length <= 1000000 &&
      !/"(?:__proto__|prototype|constructor)"\s*:/.test(raw),
  );
  for (const k of keys.slice(0, 3)) check(obj(data[k]));
  for (const k of keys.slice(0, 6)) if (k in data) check(obj(data[k]));
  for (const k of [keys[0], keys[1], keys[3]])
    for (const v of Object.values(data[k] || {})) {
      check(obj(v));
      for (const prop of ["level", "daily", "attempts", "due"])
        if (prop in v) check(Number.isFinite(v[prop]) && v[prop] >= 0);
    }
  const daily = data[keys[2]],
    coach = data[keys[4]] || {};
  if ("done" in daily) check(Array.isArray(daily.done));
  if (coach.daily)
    check(
      obj(coach.daily.base) &&
        Number.isInteger(coach.daily.weakest) &&
        coach.daily.weakest >= 0 &&
        coach.daily.weakest < 5,
    );
  if (coach.assessment)
    check(
      Array.isArray(coach.assessment) &&
        coach.assessment.every(Number.isFinite),
    );
  if (keys[6] in data) check(["light", "dark"].includes(data[keys[6]]));
  for (const [key,v] of Object.entries(data["gm-appearance"] || {})) {
    if (key === "audio") {
      // v233 added structured audio alongside the string-valued board fields.
      // Keep the same checks for local startup, cloud restore and file import.
      const packs=window.academySound?.names;
      check(obj(v) && Object.keys(v).length===4 &&
        packs?.includes(v.pack) && packs.includes(v.fast) &&
        typeof v.muted==="boolean" && Number.isFinite(v.volume) &&
        v.volume>=0 && v.volume<=1);
    } else check(typeof v === "string" && /^#?[a-zA-Z0-9_-]{1,32}$/.test(v));
  }
  if (keys[8] in data) {
    check(Array.isArray(data[keys[8]]));
    for (const x of data[keys[8]])
      check(
        obj(x) &&
          typeof x.name === "string" &&
          ["w", "b"].includes(x.side) &&
          typeof x.pgn === "string" &&
          normalize(x.pgn, x.side) === x.pgn,
      );
  }
  const s = data["gm-study"];
  if ("gm-study" in data) check(obj(s));
  if (s && Object.keys(s).length) {
    check(
      Number.isSafeInteger(s.bonus ?? 0) &&
        Object.values(s.wins || {}).every((v) => typeof v === "string"),
    );
    check(
      obj(s.wins) && obj(s.tries) && obj(s.days) && Number.isFinite(s.rating),
    );
    for (const r of Object.values(s.tries))
      check(
        obj(r) &&
          typeof r.theme === "string" &&
          /^[a-zA-Z0-9]+$/.test(r.theme) &&
          [r.errors, r.total, r.clean].every(Number.isFinite),
      );
    check(Object.values(s.days).every(Number.isFinite));
    if ("puzzle97" in s) {
      check(obj(s.puzzle97) && Object.keys(s.puzzle97).length<=200);
      for(const [id,shard] of Object.entries(s.puzzle97)) {
        check(/^s-[\w-]{1,80}$/.test(id)&&obj(shard)&&
          ["wins","misses"].every(k=>typeof (shard[k]??"")==="string" && /^[0-9a-f]{0,250}$/i.test(shard[k]??"")));
      }
    }
  }
  const extra=data.training85;
  if(extra!==undefined){
    check(obj(extra));
    for(const [k,v] of Object.entries(extra)){
      check(Object.hasOwn(profileKeys85(),k));
      if(["reviews","played","patterns","memory85","recoveries85","cache"].includes(k))
        check(Array.isArray(v)&&v.length<=120&&v.every(obj));
      if(k==="visionWhite"||k==="visionBlack"||k==="safetyCount85")check(Number.isSafeInteger(v)&&v>=0);
      if(k.startsWith("rush200:"))check(Array.isArray(v)&&v.length<=10000&&v.every((n,i)=>Number.isSafeInteger(n)&&n>=0&&(!i||n>=v[i-1])));
      if(k==="path264")check(obj(v)&&v.seen===true&&[0,400,800,1200,1600].includes(v.level));
      if(k==="habits264")check(obj(v)&&[2,3,5].includes(v.target)&&typeof v.paused==="boolean");
      if(k==="tier141")check(typeof v==="string"&&/^[a-zA-Z ]{1,32}$/.test(v));
      if(k==="journey123")check(obj(v)&&Number.isInteger(v.score)&&v.score>=0&&v.score<=3&&Number.isInteger(v.goal));
      if(k==="plan124")check(obj(v)&&Number.isInteger(v.day)&&typeof v.key==="string"&&Number.isInteger(v.lesson)&&
        typeof v.why==="string"&&Array.isArray(v.ids)&&v.ids.length<=3&&v.ids.every(x=>typeof x==="string")&&
        Array.isArray(v.done)&&v.done.every(id=>v.ids.includes(id)));
      if(k==="modeHistory279")check(Array.isArray(v)&&v.length<=60&&v.every(r=>obj(r)&&typeof r.id==="string"&&
        Number.isSafeInteger(r.at)&&["three","hill","vision","survival","3","5"].includes(r.mode)&&
        typeof r.detail==="string"&&r.detail.length<=160));
      if(k==="daily246")check(obj(v)&&Array.isArray(v.history)&&Array.isArray(v.memory)&&typeof v.focus==="string");
      if(k==="rush246")check(obj(v)&&Object.values(v).every(n=>Number.isFinite(n)&&n>=0));
      if(k==="drills")check(obj(v)&&(!v.cards||Array.isArray(v.cards)&&v.cards.every(c=>obj(c)&&typeof c.fen==="string"&&typeof c.bestU==="string")));
      if(k==="memory85")check(v.every(e=>typeof e.start==="string"&&typeof e.moves==="string"&&Number.isInteger(e.day)&&e.day>0&&e.day<100000&&
          Array.isArray(e.themes)&&obj(e.all)&&obj(e.opening)&&obj(e.endgame)&&["w","b"].includes(e.side)&&(!e.turn||typeof e.turn.fen==="string")));
      if(k==="session")check(obj(v)&&Array.isArray(v.ids)&&Array.isArray(v.done));
      if(k==="reviews")check(v.every(e=>Array.isArray(e.themes)));
      if(k==="ratings85")check(obj(v));
      if(k==="double99")check(obj(v)&&Object.keys(v).length<=24&&Object.entries(v).every(([id,outcome])=>
        /^(?:[1-9]|1[0-9]|2[0-4])$/.test(id)&&["clean","miss","fixed"].includes(outcome)));
      if(k==="follow99")check(obj(v)&&["capture","mate","check","blunder"].includes(v.skill)&&
        Array.isArray(v.sources)&&v.sources.length<=80&&v.sources.every(s=>typeof s==="string"&&s.length<=60)&&
        [v.day,v.n,v.missed].every(Number.isSafeInteger)&&v.n>0&&v.missed>=0&&v.missed<=v.n);
      if(k==="dna97"){
        const goal=x=>[1000,1500,2000].includes(x);
        check(obj(v)&&(v.goal==null||goal(v.goal))&&(v.equipped==null||goal(v.equipped))&&
          Array.isArray(v.passed)&&v.passed.length<=3&&v.passed.every(goal));
        if(v.defense!==undefined)check(Array.isArray(v.defense)&&v.defense.length<=20&&
          v.defense.every(d=>obj(d)&&typeof d.source==="string"&&d.source.length<=60&&
            ["w","b"].includes(d.side)&&Number.isSafeInteger(d.n)&&Number.isSafeInteger(d.good)&&d.n>=d.good&&d.good>=0));
      }
      if(k==="bookmark")check(obj(v)&&Number.isInteger(v.id)&&Number.isInteger(v.ply)&&typeof v.assisted==="boolean");
      if(k==="keys")check(Array.isArray(v)&&v.length===5&&v.every(key=>typeof key==="string"&&/^[a-z0-9]?$/.test(key)));
      if(k==="motion")check(["0","80","180","300"].includes(v));
      if(k==="goal")check(["0","1","2","3","4"].includes(v));
      if(k==="layout")check(["auto","Beginner","Intermediate","Advanced"].includes(v));
      if(k==="depth")check(["8","12","16","18"].includes(v));
      if(k==="pv")check(typeof v==="string"&&/^(?:[1-9]|10)$/.test(v));
      if(k==="assist")check(typeof v==="boolean");
    }
  }
  return data;
}
function restore(data, owner = null, freshDevice = false, accepted246 = null, live286 = false) {
  validate(data);
  if (
    !freshDevice && !confirm(
      "Replace included records on this device? A recovery copy will be saved first.",
    )
  )
    return;
  const before = snapshot();
  if (!freshDevice || !localStorage.getItem("gm-recovery"))
    localStorage.setItem("gm-recovery", JSON.stringify(before));
  const companion=data.training85?Object.entries(profileKeys85()):[];
  const allKeys=keys.concat(companion.map(([,key])=>key));
  const old = allKeys.map((k) => localStorage.getItem(k));
  try {
    for (const k of keys)
      if (k in data && (!live286 || syncJSON(data[k])!==syncJSON(before[k])))
        localStorage.setItem(
          k,
          k === keys[6] ? data[k] : JSON.stringify(data[k]),
        );
    for(const [name,k] of companion){
      if(live286 && syncJSON(data.training85[name])===syncJSON(before.training85?.[name]))continue;
      if(Object.hasOwn(data.training85,name))localStorage.setItem(k,JSON.stringify(data.training85[name]));
      else if(!["daily246","rush246","visionWhite","visionBlack","modeHistory279","path264","habits264","plan124","journey123","tier141","safetyCount85"].includes(name)&&!name.startsWith("rush200:"))localStorage.removeItem(k);
    }
  } catch (e) {
    allKeys.forEach((k, i) => {
      if (k in data||!keys.includes(k)) localStorage.removeItem(k);
    });
    allKeys.forEach((k, i) => {
      if (old[i] !== null) localStorage.setItem(k, old[i]);
    });
    throw e;
  }
  if (owner) localStorage.setItem("gm-sync-owner", owner);
  else localStorage.removeItem("gm-sync-owner");
  if(accepted246)remember(owner,accepted246);
  if(!live286)location.reload();
}
function action(id, fn, out = "cloudInfo") {
  const button = el(id);
  button.onclick = async (event) => {
    event?.preventDefault();
    const controls = button.closest("#cloud")
      ? document.querySelectorAll("#cloud button")
      : [button];
    controls.forEach((b) => (b.disabled = true));
    try {
      await fn();
    } catch (e) {
      el(out).textContent = e.message;
    } finally {
      controls.forEach((b) => (b.disabled = b.dataset.cooldown === "true"));
    }
  };
}
let session, remote, renewing;
const sessionKey = "gm-auth-tab-v1";
function cacheSession(value,persist) {
  if(window.academySession108)return window.academySession108.write(value,persist);
  try {
    if (value) sessionStorage.setItem(sessionKey, JSON.stringify(value));
    else sessionStorage.removeItem(sessionKey);
  } catch {}
}

export function signedIn() {
  return !!session;
}
// Avoid yielding a live move to the rendering work in its input handler.
// Expiring credentials still go through the usual shared refresh below.
export function currentAccess() {
  return session && (!session.expires_at || session.expires_at >= Date.now()/1000 + 90)
    ? session.access_token : null;
}
async function renew(old){
  if(session!==old)return;
  const latest=window.academySession108?.latest();
  if(latest?.user.id===old.user.id && latest.refresh_token!==old.refresh_token){
    session={...latest,user:old.user};
    if(!latest.expires_at||latest.expires_at>Date.now()/1000+90)return;
  }
  const current=session;
  try{
    const next=await api("/auth/v1/token?grant_type=refresh_token",{refresh_token:current.refresh_token});
    if(session===current){
      session=next;
      cacheSession(next);
    }
  }catch(error){
    if(error.expired&&session===current){
      const retry=window.academySession108?.latest();
      if(retry?.user.id===current.user.id&&retry.refresh_token!==current.refresh_token){
        session={...retry,user:current.user};
        return;
      }
      clear();
    }
    throw error;
  }
}
async function renewOnce(){
  const old=session, store=window.academySession108;
  renewing??=(store?store.exclusive(()=>renew(old)):renew(old)).finally(()=>renewing=null);
  await renewing;
}
export async function access() {
  if(!session)return null;
  if(session.expires_at&&session.expires_at<Date.now()/1000+90)await renewOnce();
  return session?.access_token;
}
window.supportSession291=async()=>{
  const token=await access();
  return token && session ? {token,id:session.user.id} : null;
};
const homeApp=window.academySession108?.installed;
function sessionNotice(){
  const note=el("device109"), keep=el("keep109");
  if(!homeApp||!note||!session)return;
  const saved=window.academySession108.latest()?.user?.id===session.user.id;
  note.hidden=false;
  keep.hidden=saved;
  el("deviceText109").textContent=saved?"Signed in on this Home Screen app.":"This sign-in is only saved for this window.";
}
async function connected(value,persist=el("stay108")?.checked) {
  if(value?.user?.is_anonymous)throw Error("Finish verifying your account to continue.");
  claimMates(value.user.id);
  session = value;
  import("./video228.js").then(m=>m.creditVideo(value.access_token)).catch(()=>{});
  if(persist!==null)cacheSession(value,persist);
  if (window.academyLocalProfile !== value.user.id) {
    location.replace(loginRoute());
    return;
  }
  el("code").value = el("playerPassword").value = "";
  info("Signed in as " + session.user.email);
  el("credentials").hidden = true;
  funnel240("verified",value.access_token);
  let plan;
  const firstVisit=await verifyProfile(api,clear,choice=>{plan=choice});
  if (session?.user?.id !== value.user.id) return;
  await prepareViews(auth,firstVisit===true);
  if (firstVisit === true && session?.user?.id === value.user.id)
    import("./src/growth/funnelTracker.js").then(m=>m.track("guest_converted")).catch(()=>{});
  // Profile and 13+ onboarding have completed. Keep the optional import off the critical path.
  if(session?.user?.id===value.user.id){
    import('/quick/member.js').then(({attach})=>{
      if(session?.user?.id!==value.user.id)return;
      return attach({account:value.user.id,newlyCreated:firstVisit===true,age13:true,access},el("sync"));
    }).catch(()=>{ /* Member access remains available if Quick Play is offline. */ });
  }
  el("authPrompt").hidden=true;
  if (session?.user?.id !== value.user.id) return;
  import("./plan240.js").then(m=>m.initPlan(firstVisit,plan)).catch(()=>{});
  bindMemberControls();
  el("sync").hidden=false;
  // Finish onboarding on Home, before entry scripts read the callback URL.
  if(firstVisit)history.replaceState(null,"",location.pathname);
  normalize ??= (await import("./repertoire.js")).normalize;
  sessionNotice();
  if (session?.user?.id !== value.user.id) return;
  try { await refresh(); }
  catch(error) {
    if(error.expired) throw error;
    info("Cloud sync paused. Reconnect to restore progress.");
    await startAcademy();
    return;
  }
  if (session?.user?.id !== value.user.id) return;
  try {
    if (prepareProfile98(value.user.id)) return;
  } catch {
    // Membership was verified above. A rejected backup must not lock out
    // the player or be used as the basis for any automatic upload.
    resetAutoSync();
    info("Cloud sync paused. Check your saved progress in My Account before syncing.");
    await startAcademy();
    return;
  }
  await startAcademy();
  await enableAutoSync();
  displayMedal(value.user.id,access,el("firstMedal291")).catch(()=>{});
  await autoSave();
}
const info = (s) => {
  el("cloudInfo").textContent = s;
  const recovery = /choose|confirmation|paused|could not be confirmed/i.test(s);
  if(el("cloudRecovery"))el("cloudRecovery").hidden = !recovery;
};
// Automatic saves use the existing revision-checked RPC. Never overwrite
// a remote revision that this device has not explicitly loaded.
let syncBase = null, syncOwner = null, syncing = false;
let initial286=null;
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])]));
  return value;
}
const syncJSON = value => JSON.stringify(canonical(value));

function resetAutoSync() { initial286=null; syncBase = null; syncOwner = null; }
function pristine(data) {
  if(data.training85 && Object.keys(data.training85).some(k=>!["ratings85"].includes(k)))return false;
  const emptyObject = v => obj(v) && Object.keys(v).length === 0;
  return keys.every(k => {
    const v = data[k];
    if (k === "gm-ui-mode" || k === "gm-appearance") return true;
    if (k === "gm-lines") return Array.isArray(v) && !v.length;
    if (emptyObject(v)) return true;
    if (k === "gm-study") return obj(v) && Object.entries(v).every(([key, value]) =>
      (["wins","tries","days","cosmetics","questClaims","puzzle97"].includes(key) && emptyObject(value)) ||
      (key === "rating" && value === 1000) || (key === "bonus" && value === 0) || (key === "migrated" && value === true));
    if (k === "gm-daily-plan") return obj(v) && Object.keys(v).every(key => ["day","done"].includes(key)) && Array.isArray(v.done) && !v.done.length;
    if (k === "gm-coach-v1") return obj(v) && Object.keys(v).every(key => key === "daily") &&
      obj(v.daily) && Object.keys(v.daily).every(key => ["day","base","weakest"].includes(key));
    return false;
  });
}
function progressLabel(data) {
  const study = data["gm-study"];
  if (!study?.wins) return "No recorded training";
  const wins = Object.keys(study.wins);
  const lessons = wins.filter(k => /^unit[0-9]+$/.test(k)).length;
  return wins.length+" mastered exercises, "+lessons+" course lessons";
}
// This field is re-created on page load even when no training occurred.
function comparable(data) {
  // Visits alone on another device do not count as an unsaved training edit.
  if(data.training85){
    const extra={...data.training85};
    if(extra.drills){
      extra.drills={...extra.drills};delete extra.drills.last;delete extra.drills.visits;
      if(extra.drills.actions){extra.drills.actions={...extra.drills.actions};delete extra.drills.actions.visit;}
    }
    data={...data,training85:extra};
  }
  const coach = {...data["gm-coach-v1"]};
  delete coach.daily;
  return syncJSON({...data, "gm-coach-v1":coach});
}
function baselineKey(owner) {
  return "gm-profile-v81:" + owner + ":sync-baseline";
}
function remember(owner, row) {
  try {
    localStorage.setItem(baselineKey(owner), JSON.stringify({
      revision:row.revision, content:comparable(row.payload)
    }));
  } catch {
    // Storage pressure must never cause an unverified cloud write.
    localStorage.removeItem(baselineKey(owner));
  }
}
function prior(owner) {
  try {
    const last = JSON.parse(localStorage.getItem(baselineKey(owner)));
    if (Number.isSafeInteger(last?.revision) && last.revision > 0 &&
        typeof last.content === "string") return last;
  } catch {}
  return null;
}
// Merge only edits with a verified common ancestor. Never infer ownership.
function reconcile246(base,left,right){
 const equal=(a,b)=>syncJSON(a)===syncJSON(b);
 function combine(b,l,r,path){
  // A restored set of Climb credits may already exist on both devices.
  // Don't add its counters twice when merging unrelated account changes.
  if(/^(?:gm-study\.(?:tries|days))$/.test(path) && equal(l,r) &&
     equal(left["gm-study"]?.wins,right["gm-study"]?.wins) &&
     equal(left["gm-study"]?.tries,right["gm-study"]?.tries) &&
     Object.keys(left["gm-study"]?.wins||{}).some(k=>k.startsWith("climb204-")&&!base["gm-study"]?.wins?.[k]))return l;
  if(equal(b,l))return r;
  if(equal(b,r))return l;
  if(l===undefined||r===undefined)throw Error('Concurrent deletion');
  if(/^(gm-study\.(tries\.[^.]+\.(clean|total|errors)|days\.[^.]+)|gm-(academy-v1|tactics-v3)\.[^.]+\.attempts)$/.test(path)&&
    [b??0,l,r].every(Number.isSafeInteger)&&Math.min(l,r)>=(b??0))return l+r-(b??0);
  if(equal(l,r)&&!obj(l))return l;
  if(/^gm-study\.puzzle97\.[^.]+\.(wins|misses)$/.test(path)){
   return Array.from({length:Math.max(l.length,r.length)},(_,i)=>
    (parseInt(l[i]||'0',16)|parseInt(r[i]||'0',16)).toString(16)).join('');
  }
  // A curriculum row is a tuple, not a list of unique values. Keep a clean
  // pass and its schedule even when a later attempt needs another review.
  if(path.startsWith("training85.drills.curriculum142.")&&Array.isArray(l)&&Array.isArray(r)){
    const latest=l[0]>r[0]||(l[0]===r[0]&&l[2]===l[3])?l:r;
    const row=latest.slice();
    row[1]=Math.max(l[1],r[1],l[1]+r[1]-(b?.[1]||0));
    row[4]=Math.max(l[4],r[4]);
    row[5]=Math.max(l[5]||0,r[5]||0)||null;
    return row;
  }
  if(path.startsWith('training85.rush200:'))return l.length>r.length||(l.length===r.length&&l.at(-1)<r.at(-1))?l:r;
  if(path==='training85.daily246.daily'){
    if(l.day!==r.day)return l.day>r.day?l:r;
    const progress=x=>[x.results?.length||0,x.index||0,x.work?.moves?.length||0,x.work?.misses||0];
    const a=progress(l),c=progress(r);
    for(let i=0;i<a.length;i++)if(a[i]!==c[i])return a[i]>c[i]?l:r;
    return r;
  }
  if(path==='training85.session'||path==='training85.plan124'){
    if(l.day!==r.day)return l.day>r.day?l:r;
    const best=l.done.length>r.done.length?l:r;
    if(!equal(l.ids,r.ids)||l.lesson!==r.lesson)return best;
    const merged={...best,done:[...new Set([...l.done,...r.done])].filter(x=>best.ids.includes(x))};
    for(const k of ['played','studied','started'])if(l[k]||r[k])merged[k]=true;
    return merged;
  }
  if(path==="training85.modeHistory279")return [...new Map([...l,...r].map(row=>[row.id,row])).values()].sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,60);
  if(path==="training85.drills.cards"){
    const cards=new Map();
    for(const row of [...l,...r]){
      const key=row.fen.split(" ").slice(0,4).join(" "),old=cards.get(key);
      if(!old || (row.repetitions||0)>(old.repetitions||0) ||
        (row.repetitions===old.repetitions&&(row.solved||0)>(old.solved||0)))cards.set(key,row);
    }
    return [...cards.values()].slice(0,100);
  }
  if(path==="training85.drills.weekly142")return [...new Map([...l,...r].map(x=>[x.week,x])).values()].sort((a,b)=>b.week-a.week).slice(0,12);
  if(path==="training85.drills.actions"&&left.training85.drills.week!==right.training85.drills.week)
    return left.training85.drills.week>right.training85.drills.week?l:r;
  if(path.startsWith("training85.drills.actions.")&&[b??0,l,r].every(Number.isSafeInteger))return Math.max(l,r,l+r-(b??0));
  if(["training85.habits264","training85.path264","training85.journey123","training85.tier141","training85.bookmark"].includes(path))return r;
  if(path==='gm-daily-plan'&&l.day!==r.day)return l.day>r.day?l:r;
  if(path==='gm-coach-v1.daily')return l;
  if(path==='gm-study.lab286'||path==='gm-study.review286')return r;
  if(path==='gm-study.vision286'||path==='gm-study.rush286'){
    if(l.id===r.id)return l.seq>r.seq?l:r;
    return l.started>r.started?l:r;
  }
  if(path==='gm-daily-plan.done')return Array.from({length:Math.max(l.length,r.length)},(_,i)=>
    l[i]===b?.[i]?!!r[i]:!!l[i]);
  if(path==='gm-study.rating'||path==='gm-study.bonus'){
   if([b,l,r].every(Number.isFinite))return Math.max(0,r+(l-b));
   return r;
  }
  if(/^gm-study\.wins\./.test(path))return l<r?l:r;
  if(path.startsWith('training85.double99.'))return l==='fixed'||r==='fixed'?'fixed':'clean';
  if(obj(l)&&obj(r)&&(obj(b)||b===undefined)){
   const result={};
   for(const k of new Set([...Object.keys(l),...Object.keys(r)])){
    if(['constructor','prototype','__proto__'].includes(k))throw Error('Invalid key');
    const value=combine(b?.[k],l[k],r[k],path?path+'.'+k:k);
    if(value!==undefined)result[k]=value;
   }
   return result;
  }
  if(Array.isArray(l)&&Array.isArray(r)){
   if(path==='gm-lines')throw Error('Concurrent repertoire edit');
   const rows=new Map();
   for(const row of [...l,...r]){
    const key=obj(row)?(row.id??row.source??(path==='training85.daily246.history'?row.day:undefined)??syncJSON(row)):syncJSON(row);
    if(!rows.has(key))rows.set(key,row);
   }
   const items=[...rows.values()];
   if(/^training85\.(reviews|played|memory85|patterns|recoveries85|cache)$/.test(path))
     return items.sort((a,b)=>(b.day||0)-(a.day||0)).slice(0,path==="training85.memory85"?80:120);
   return items;
  }
  if(typeof l==='number'&&typeof r==='number'&&!/goal|layout|depth|appearance/.test(path))return Math.max(l,r);
  if(/^training85\.(reviews|patterns|drills|cache|follow99|bookmark)\./.test(path))return l;
  throw Error('Conflicting preferences');
 }
 if(equal(left,right))return left;
 return validate(combine(base,left,right,''));
}
function mergeRevision246(owner,local,cloud,last){
 if(!last||!remote||remote.revision<=last.revision||pristine(local)||pristine(cloud))return false;
 try{
  const merged=reconcile246(JSON.parse(last.content),local,cloud);
  // Preserve the last accepted base for the next CAS, even after an offline restart.
  if(comparable(merged)!==comparable(local)){
   if(window.inMatch||document.hidden||el('home')?.classList?.contains('hidden')||document.querySelector?.('dialog[open]'))return false;
   localStorage.setItem('gm-recovery',JSON.stringify(local));
   restore(merged,owner,true,remote);
  }else{
   remember(owner,remote);
   syncOwner=owner;syncBase=syncJSON(cloud);
  }
  return true;
 }catch{return false}
}
function conflict(local, cloud) {
  resetAutoSync();
  info("Automatic saving paused. This device has " + progressLabel(local) +
    ". Your cloud copy has " + progressLabel(cloud) +
    ". Export a backup before choosing which copy to keep.");
}
async function enableAutoSync() {
  const owner = session?.user?.id;
  if (!owner || window.academyLocalProfile !== owner || remote === undefined) return;
  const local = validate(snapshot());
  if (!remote && pristine(local) && !localStorage.getItem("gm-sync-owner")) {
    localStorage.setItem("gm-sync-owner", owner);
  }
  if (localStorage.getItem("gm-sync-owner") !== owner) {
    resetAutoSync();
    info("Cloud setup needs confirmation. Export a backup, then choose Upload to keep this device’s progress" +
      (remote ? " or Restore cloud copy to use your cloud progress." : "."));
    return;
  }
  if (remote) {
    const cloud = validate(remote.payload);
    const last = prior(owner);
    const cloudContent = comparable(cloud), localContent = comparable(local);
    if (cloudContent !== localContent) {
      // A player can customize the board before completing any training.
      // Only accept a one-sided change against a confirmed revision.
      const appearanceOnly = Object.hasOwn(cloud, "gm-appearance") &&
        comparable({...local, "gm-appearance":cloud["gm-appearance"]}) === cloudContent;
      if (last && remote.revision > last.revision && last.content === localContent &&
          keys.every(k => k in cloud) && (appearanceOnly || !pristine(cloud))) {
        resetAutoSync();
        if (appearanceOnly) {
          localStorage.setItem("gm-appearance", JSON.stringify(cloud["gm-appearance"]));
          remember(owner, remote);
          location.reload();
        } else restore(cloud, owner, true);
        return;
      }
      // A new member's first rating may arrive between the initial backup and
      // an immediate reload. Allow only that addition to an otherwise identical
      // confirmed snapshot. Never replace existing training with an empty copy.
      const firstRating = !cloud.training85 && local.training85?.ratings85 &&
        Object.keys(local.training85).length===1 &&
        comparable({...local,training85:undefined})===cloudContent;
      if(mergeRevision246(owner,local,cloud,last))return;
      if (!last || last.revision !== remote.revision || last.content !== cloudContent ||
          (pristine(local) && !firstRating && !appearanceOnly)) return conflict(local, cloud);
      syncOwner = owner;
      syncBase = syncJSON(cloud);
      if(firstRating)soon85();
      window.dispatchEvent?.(new Event("syncReady99"));
      return;
    }
    remember(owner, remote);
    info("Progress synced to cloud.");
  }
  syncOwner = owner;
  initial286=remote?null:{owner,local};
  syncBase = remote ? syncJSON(local) : "";
  window.dispatchEvent?.(new Event("syncReady99"));
}
// Coach and other deep links can write a session before the first sync.
// Check ownership and the verified revision before those screens initialize.
function prepareProfile98(id) {
  if (remote === undefined || window.academyLocalProfile !== id || session?.user?.id !== id) return false;
  const owner = localStorage.getItem("gm-sync-owner");
  if (owner && owner !== id) return false;
  const local = validate(snapshot());
  if (!remote) {
    if (!owner && pristine(local)) localStorage.setItem("gm-sync-owner",id);
    return false;
  }
  const cloud = validate(remote.payload);
  const study = cloud["gm-study"];
  const durable = Object.keys(study?.wins || {}).length || Object.keys(study?.puzzle97 || {}).length ||
    cloud.training85?.dna97 || cloud.training85?.double99 || cloud.training85?.follow99;
  if (pristine(local) && (!owner || durable)) {
    restore(cloud,id,true);
    return true;
  }
  if (owner === id && comparable(local) === comparable(cloud)) remember(id, remote);
  return false;
}
async function autoSave() {
  if (window.inMatch || syncing || !navigator.onLine || !session || session.user.id!==window.academyLocalProfile || localStorage.getItem("gm-sync-owner") !== session.user.id || syncOwner !== session.user.id || syncBase === null || remote === undefined) return;
  const owner = syncOwner;
  syncing = true;
  try {
    const data = validate(snapshot()), raw = syncJSON(data);
    if (raw === syncBase || (remote && comparable(data)===comparable(remote.payload))) return;
    if (remote && pristine(data) && !pristine(validate(remote.payload)))
      return conflict(data, remote.payload);
    const expected = remote?.revision || 0;
    const previous=remote;
    const mark=baselineKey(owner)+":pending246",ticket=crypto.randomUUID();
    if(localStorage.getItem(mark)){
      try{await refresh()}catch{remote=previous;throw Error("Retry pending")}
      if(session?.user?.id!==owner||syncOwner!==owner)return;
      if(remote?.revision!==previous?.revision){
        if(!remote){remote=previous;return}
        if(prior(owner)?.revision===remote.revision&&prior(owner).content===comparable(remote.payload)){
          syncBase=syncJSON(remote.payload);return;
        }
        if(comparable(data)===comparable(remote.payload)){remember(owner,remote);syncBase=raw;return}
        try{if(applyLive286(owner,previous))return}catch(e){remote=previous;throw e}
        if(window.inMatch||document.hidden||el("home")?.classList?.contains("hidden")||document.querySelector?.("dialog[open]")){remote=previous;return}
        if(mergeRevision246(owner,validate(snapshot()),validate(remote.payload),prior(owner)))return;
        return conflict(snapshot(),remote.payload);
      }
    }
    localStorage.setItem(mark,JSON.stringify({ticket,expected,content:comparable(data)}));
    try{
      const rev=await api("/rest/v1/rpc/academy_save246", {expected, snapshot:data,player:owner,ticket_id:ticket});
      if(session?.user?.id!==owner||syncOwner!==owner)return;
      if(rev===expected+1){
        remote={revision:rev,payload:data};
        remember(owner,remote);syncBase=raw;
        if(JSON.parse(localStorage.getItem(mark))?.ticket===ticket)localStorage.removeItem(mark);
        info("Progress automatically saved.");return;
      }
    }catch(err){
      if(session?.user?.id!==owner||syncOwner!==owner)return;
      try{await refresh()}catch{remote=previous;throw err}
      if(session?.user?.id!==owner||syncOwner!==owner)return;
      if(!remote||remote.revision<=expected){remote=previous;throw err}
      if(prior(owner)?.revision===remote.revision&&prior(owner).content===comparable(remote.payload)){syncBase=syncJSON(remote.payload);return}
      if(comparable(remote.payload)===comparable(data)){
        remember(owner,remote);syncBase=raw;return;
      }
      try{if(applyLive286(owner,previous))return}catch(e){remote=previous;throw e}
      if(document.hidden||window.inMatch||el('home')?.classList?.contains('hidden')||document.querySelector?.('dialog[open]')){
        remote=previous;return;
      }
      if(mergeRevision246(owner,validate(snapshot()),validate(remote.payload),prior(owner)))return;
      return conflict(snapshot(),remote.payload);
    }
    if (session?.user?.id !== owner) return;
    await refresh();
    if (session?.user?.id !== owner) return;
    if (syncJSON(remote?.payload) !== raw) {
      try{if(applyLive286(owner,previous))return}catch(e){remote=previous;throw e}
      resetAutoSync();
      info("Cloud copy changed. Choose a copy before resuming automatic saves.");
      return;
    }
    remember(owner, remote);
    syncBase = raw;
    info("Progress automatically saved.");
  } catch {
    info("Local progress retained. Automatic sync will retry.");
  } finally { syncing = false; }
}
// Keep the current screen mounted. Only a verified newer profile can be
// merged, using the revision this tab actually saw, not another tab's cursor.
function applyLive286(owner,old){
  if(!remote||!Number.isSafeInteger(remote.revision)||remote.revision<=(old?.revision||0)||
     owner!==syncOwner||owner!==session?.user?.id||owner!==window.academyLocalProfile||
     localStorage.getItem("gm-sync-owner")!==owner||window.inMatch||document.hidden)return false;
  const local=validate(snapshot()),cloud=validate(remote.payload);
  if(!keys.every(k=>k in cloud)||pristine(cloud)&&!pristine(local))return false;
  const base = old?.payload??(initial286?.owner===owner?initial286.local:null);
  let next=cloud;
  if(!base){
    if(!pristine(local)&&comparable(local)!==comparable(cloud))return false;
  }else if(comparable(local)!==comparable(base)){
    next=reconcile246(base,local,cloud);
  }
  const changed=[...keys.filter(k=>syncJSON(next[k])!==syncJSON(local[k])),
    ...Object.keys(profileKeys85()).filter(k=>syncJSON(next.training85?.[k])!==syncJSON(local.training85?.[k]))];
  if(syncJSON(next["gm-study"]?.review286)!==syncJSON(local["gm-study"]?.review286))changed.push("review286");
  for(const k of ['vision286','rush286'])if(syncJSON(next['gm-study']?.[k])!==syncJSON(local['gm-study']?.[k]))changed.push(k);
  if(changed.length)restore(next,owner,true,remote,true);
  else remember(owner,remote);
  syncBase=syncJSON(cloud);
  if(changed.length)window.dispatchEvent(new CustomEvent("progressLive286",{detail:{owner,changed}}));
  if(comparable(next)!==comparable(cloud))soon85();
  return true;
}
// Recheck on return and while any signed-in screen remains visible.
let archivePoll330;
export function registerArchivePoll330(owner,prepare){
  archivePoll330={owner,prepare,retryAt:0};
}
async function progressMetadata330(owner,periodic) {
  const separate=()=>api("/rest/v1/academy_progress?select=revision,modified,owner&owner=eq."+encodeURIComponent(owner));
  const target=archivePoll330;
  if(!periodic||target?.owner!==owner||target.retryAt>Date.now())return separate();
  let ticket;
  try { ticket=target.prepare(); } catch { return separate(); }
  if(!ticket)return separate();
  try {
    const result=await api("/rest/v1/rpc/academy_poll330",{player:owner,after_seq:ticket.after});
    if(target!==archivePoll330||owner!==syncOwner||owner!==session?.user?.id||
       owner!==window.academyLocalProfile||window.inMatch||document.hidden||!navigator.onLine)
      throw Error("Poll interrupted");
    if(result?.owner!==owner||result.after!==ticket.after||!Array.isArray(result.rows)||
       result.rows.length>16||(result.progress!==null&&result.progress?.owner!==owner))
      throw Error("Unexpected poll response");
    // Don't hold the profile write lock while a large archive drains.
    void ticket.accept(result.rows).catch(()=>{});
    return result.progress ? [result.progress] : [];
  } catch(error) {
    target.retryAt=Date.now()+60000;
    if(error?.status===404&&owner===syncOwner&&session?.user?.id===owner&&
       owner===window.academyLocalProfile&&!document.hidden&&!window.inMatch&&navigator.onLine)
      return separate();
    throw error;
  }
}
async function checkDashboard(periodic=false) {
  if (window.inMatch||syncing||!syncOwner||remote===undefined||!navigator.onLine||document.hidden||
     syncOwner!==session?.user?.id||syncOwner!==window.academyLocalProfile)return;
  const owner = syncOwner;
  const old = remote;
  syncing = true;
  try {
    // Do not skip reconciliation after a write whose acknowledgement was lost.
    const pending=baselineKey(owner)+":pending246";
    if(old && Number.isSafeInteger(old.revision) && !localStorage.getItem(pending)) {
      const meta=await progressMetadata330(owner,periodic===true);
      if(session?.user?.id!==owner || syncOwner!==owner || window.academyLocalProfile!==owner) return;
      if(Array.isArray(meta) && meta.length===1 && meta[0]?.owner===owner &&
         meta[0].revision===old.revision && (!old.modified || old.modified===meta[0].modified) &&
         !localStorage.getItem(pending)) return;
    }
    await refresh();
    if (session?.user?.id !== owner || owner !== syncOwner) return;
    if(old?.revision!==remote?.revision&&!applyLive286(owner,old))remote=old;
  } catch {
    if (session?.user?.id === owner) remote = old;
  } finally { syncing = false; }
}
// Persist locally first. A hidden tab can be suspended before debounce fires.
function flushProgress279(){
  clearTimeout(pendingSync85);
  void autoSave();
}
document.addEventListener?.("visibilitychange",()=>document.hidden?flushProgress279():checkDashboard());
window.addEventListener("pagehide",flushProgress279);
window.addEventListener("pageshow",checkDashboard);
window.addEventListener("visit", ({detail}) => {
  if(detail)queueMicrotask(checkDashboard);
});
setInterval(autoSave, 15000);
// Metadata only on unchanged accounts. Skip background and competitive play.
setInterval(()=>{if(!document.hidden&&!window.inMatch&&syncOwner)checkDashboard(true)},4000);
window.addEventListener("focus",checkDashboard);
window.addEventListener("online",async()=>{
 const id=session?.user?.id;
 if(!id||id!==window.academyLocalProfile||syncing||window.inMatch)return;
 if(remote===undefined){
  try{await refresh();if(session?.user?.id===id)await enableAutoSync()}catch{return}
 }
 await checkDashboard();await autoSave();
});
let pendingSync85;
window.addEventListener("practiceResult279",({detail})=>{
  const id=session?.user?.id;
  if(!id || id!==window.academyLocalProfile || window.inMatch || !detail ||
     !["vision","three","hill","3","5","survival"].includes(detail.mode) ||
     typeof detail.detail!=="string" || detail.detail.length>160)return;
  try{
    const key=profileKeys85().modeHistory279;
    const history=JSON.parse(localStorage.getItem(key)||"[]");
    history.unshift({id:crypto.randomUUID(),at:Date.now(),mode:detail.mode,detail:detail.detail});
    localStorage.setItem(key,JSON.stringify(history.slice(0,60)));
    soon85();
  }catch{info("Unable to save this practice result. Check available storage.")}
});
function soon85(){
  clearTimeout(pendingSync85);
  pendingSync85=setTimeout(()=>{if(syncing)soon85();else autoSave()},750);
}
for(const event of ["progressStored279","reviewCardsChanged","recallChanged","lessonStep85","lessonFinished125","save85","review66","practiceFinished","puzzleSolved125","lessonSolved244","move245","archive246"])
  window.addEventListener(event,soon85);
window.addEventListener("storage",e=>{if(e.key===baselineKey(syncOwner))checkDashboard()});
window.addEventListener("storageChanged291",soon85);

export async function board280(args){
  const player=window.academyLocalProfile;
  if(!player||session?.user?.id!==player||window.inMatch)throw Error("Account changed");
  const result=await api("/rest/v1/rpc/academy_board280",{...args,player});
  if(session?.user?.id!==player)throw Error("Account changed");
  return result;
}
async function api(path, body, method = body ? "POST" : "GET") {
  if (
    session &&
    !path.startsWith("/auth/v1/token") &&
    !path.includes("/logout")
  )
    await access();
  const r = await fetch(project + path, {
    method,
    cache: "no-store",
    redirect: "error",
    ...(path==="/rest/v1/rpc/academy_board280"&&body?.ticket?{keepalive:true}:{}),
    // A timed-out profile write is reconciled through membership, never replayed.
    signal: (path==="/rest/v1/rpc/academy_poll330" || path==="/rest/v1/rpc/academy_board280" || path==="/rest/v1/rpc/academy_save246" || path==="/rest/v1/rpc/save_academy_v81" || method==="GET" || path==="/rest/v1/rpc/academy_membership" ||
      path==="/rest/v1/rpc/academy_first_profile") && AbortSignal.timeout
      ? AbortSignal.timeout(15000) : undefined,
    headers: {
      apikey: publishable,
      "Content-Type": "application/json",
      ...(session && !path.startsWith("/auth/v1/token")
        ? { Authorization: "Bearer " + session.access_token }
        : {}),
    },
    body: JSON.stringify(body),
  });
  if (r.status===404 && path==="/rest/v1/rpc/academy_poll330")throw Object.assign(Error("Combined poll unavailable"),{status:404});
  if (r.status===401 && path==="/auth/v1/token?grant_type=password")
    throw Error("Check your email and password.");
  if (r.status>=500 || r.status===429)
    throw Object.assign(Error(r.status===429?"Too many requests. Wait before trying again.":
      method==="GET"?"Service temporarily unavailable. Try again shortly.":"Could not confirm this request. Check its status before retrying."),
      {status:r.status,uncertain:method!=="GET" && r.status>=500});
  if (r.status === 401 || (r.status === 400 && path.includes("grant_type=refresh_token")))
    throw Object.assign(Error("Session expired. Sign in again."), { expired: true });
  if (!r.ok && path.startsWith("/auth/v1/")) {
    const { code } = await r.json().catch(() => ({}));
    if (r.status === 429)
      throw Error("Too many requests. Wait before trying again.");
    if (path === "/auth/v1/verify" && (code === "otp_expired" || [400,403,422].includes(r.status)))
      throw Error("Invalid or expired code. Enter the newest code for this email or request another.");
    if (code === "email_not_confirmed")
      throw Error("Confirm your email before signing in.");
    if (code === "invalid_credentials")
      throw Error("Check your email and password.");
    if (path.startsWith("/auth/v1/signup"))
      throw Error(
        "Registration failed. Email delivery may be restricted. Check the address and try again later.",
      );
  }
  if (!r.ok)
    throw Error(
      r.status === 401
        ? "Session expired. Sign in again."
        : "Request failed. Check the code, connection and project configuration or sign in again.",
    );
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}
async function refresh() {
  remote = undefined;
  // Staff sessions can have broader row visibility. A personal backup must
  // always be read for one verified profile, even on an admin device.
  const owner=session?.user?.id;
  if(!owner || window.academyLocalProfile!==owner)throw Error("Account changed.");
  const rows = await api(
    "/rest/v1/academy_progress?select=revision,modified,payload,owner&owner=eq."+encodeURIComponent(owner),
  );
  if(session?.user?.id!==owner || window.academyLocalProfile!==owner ||
     !Array.isArray(rows) || rows.length>1 || (rows.length && rows[0]?.owner!==owner))
    throw Error("Could not verify progress ownership.");
  if(owner&&window.academyLocalProfile===owner){
    const mark=baselineKey(owner)+":pending246";
    const pending=JSON.parse(localStorage.getItem(mark));
    if(pending&&rows[0]?.revision>pending.expected){
      const rev=await api("/rest/v1/rpc/academy_save246",{player:owner,ticket_id:pending.ticket});
      if(session?.user?.id!==owner)return;
      if(rev===pending.expected+1&&rev>(prior(owner)?.revision??0)){
        localStorage.setItem(baselineKey(owner),JSON.stringify({revision:rev,content:pending.content}));
      }
      if(JSON.parse(localStorage.getItem(mark))?.ticket===pending.ticket)localStorage.removeItem(mark);
    }
  }
  remote = rows[0] || null;
  el("revision").textContent = remote
    ? "Cloud revision " +
      remote.revision +
      " · " +
      new Date(remote.modified).toLocaleString()
    : "No cloud copy yet.";
}
function clear() {
  try {
    if (window.academyPushLogout118) window.academyPushLogout118(false);
    else navigator.serviceWorker?.controller?.postMessage({type:"push118",device:null,owner:null});
  } catch { /* A missing service worker must never prevent sign-out. */ }
  resetAutoSync();
  lockScreen();
  session = null;
  cacheSession(null);
  if (window.academyLocalProfile !== "guest") {
    location.replace(location.pathname + "?account=1");
    return;
  }
  window.dispatchEvent(new Event("identityChanged"));
  remote = undefined;
  el("credentials").hidden = false;

  el("email").value =
    el("code").value =
    el("playerPassword").value =
      "";
  info("Sign in to continue.");
}
if (
  /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(project) &&
  publishable.startsWith("sb_publishable_")
) {
  el("cloud").hidden = false;
  // The same form handles direct sign-in, registration and protected links.
  // Keep its native Enter action in sync with the visible primary button.
  const login = el("passwordLogin"), signup = el("registerPlayer");
  el("loginForm").onsubmit = (event) => {
    event.preventDefault();
    (login.hidden ? signup : login).click();
  };
  const popup=window.academyLocalProfile==="guest" && el("landing86") ? el("access90") : null;
  let pendingPage="", providerRequest;
  function loadProviders(){
    if(session)return;
    providerRequest??=providers().catch(()=>{providerRequest=undefined;});
  }
  const age=ageScreen(el);
  const send=el("sendCode"), codeStatus=document.createElement("p");
  codeStatus.id="emailStatus109";
  codeStatus.setAttribute("role","status");
  el("signIn").before(codeStatus);
  el("code").setAttribute("aria-describedby",codeStatus.id);
  function clearSecret(){
    age.reset();
    const field=el("playerPassword");
    if(field.type==="text")el("credentials").querySelector(".eyeToggle").click();
    field.value=el("code").value="";
    codeStatus.textContent="";
    el("credentials").querySelector("details").open=false;
    el("cloudInfo").textContent="";
  }
  function showAuthForm(joining) {
    age.show(joining);
    if(joining){
      funnel240("signup");
      if(pendingMates().length&&!hasGuest())activeGuest().then(active=>{
        if(active&&login.hidden&&(!popup||popup.open)){
          el("playerPassword").value="";
          el("playerPassword").closest(".passwordField").hidden=true;
          el("playerPassword").required=false;
          el("registration81").textContent="Confirm your email first, then set your password.";
        }
      }).catch(()=>{});
    }
    if(popup){
      const title=el("authTitle90");
      title.dataset.t=joining?"register":"login";
      title.textContent=window.publicLocale90.t(title.dataset.t);
    }
    const password = el("playerPassword"), switcher = el("switchAuth");
    el("authPrompt").textContent = joining
      ? "Get training matched to your level and track progress from your first signed-in session. Free, no card required."
      : "Sign in to play and train.";
    login.hidden = joining;
    login.type = joining ? "button" : "submit";
    signup.hidden = !joining;
    signup.type = joining ? "submit" : "button";
    signup.classList.toggle("primary", joining);
    password.autocomplete = joining ? "new-password" : "current-password";
    const linking=joining && hasGuest();
    password.closest(".passwordField").hidden=linking;
    password.required=!linking;
    if (joining) password.minLength = 12;
    else password.removeAttribute("minlength");
    el("registration81").hidden = !joining;
    el("registration81").textContent = linking?"Confirm your email first, then set your password.":"Use at least 12 characters and confirm your email.";
    switcher.hidden = false;
    switcher.textContent = joining ? "Already a member? Sign in" : "New here? Create Free Account";
    switcher.onclick = () => {
      if(!popup)return location.assign(joining ? "?account=1" : "?join=1");
      clearSecret();
      showAuthForm(!joining);
      popup.scrollTop=0;
    };
    el("back86").hidden = !!popup;
    el("back86").onclick = () => location.assign(location.pathname);
  }
  if(popup){
    const panel=el("account").querySelector(".panel");
    const original=panel.parentNode;
    const close=el("dismissAccount90");
    const busy=()=>login.disabled||signup.disabled;
    window.openAccess90=(joining=false,returnPage="")=>{
      if(popup.open)return;
      loadProviders();
      pendingPage=returnPage;
      clearSecret();
      document.body.append(popup);
      popup.append(panel);
      window.publicLocale90.refresh(popup);
      showAuthForm(joining);
      popup.showModal();
      popup.scrollTop=0;
    };
    document.querySelectorAll("#landing86 [data-auth]").forEach(b=>{
      b.onclick=()=>window.openAccess90(b.dataset.auth==="join");
    });
    close.onclick=()=>{if(!busy())popup.close();};
    popup.oncancel=e=>{if(busy())e.preventDefault();};
    popup.onclick=e=>{
      if(e.target!==popup||busy())return;
      const r=popup.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)popup.close();
    };
    popup.onclose=()=>{
      if(popup.open)return;
      clearSecret();
      el("email").value="";
      original.prepend(panel);
      auth.append(popup);
      if(pendingPage)loginRoute();
      pendingPage="";
      if(window.quickFromHome && !session && !location.hash && (!location.search||location.search==="?join=1"||location.search==="?account=1"))location.replace("/");
    };
  }
  const callback = location.origin + location.pathname;
  const key = "academy.oauth." + location.pathname;
  // Email links and installed-app callbacks may open a separate tab.
  // Only use the short-lived verifier inside the same app storage container.
  const handoffKey="gm-oauth-pending109";
  function pendingOAuth(){
    try{
      const data=JSON.parse(localStorage.getItem(handoffKey)||"null");
      if(data?.until>Date.now() && data.path===location.pathname)return data;
      localStorage.removeItem(handoffKey);
    }catch{}
    return null;
  }
  pendingOAuth();
  if(homeApp){
    const support=el("emailAccess109");
    if(support){
      support.querySelector("summary").textContent="Sign in with an email code";
      support.querySelector("p").textContent="Enter the code here. If you receive a link, request and open it in the same browser instead of the Home Screen app.";
      el("sendCode").textContent="Send sign-in code";
    }
  }
  const query = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.slice(1));
  // A verification link opened in the current tab can be a fragment-only
  // navigation. Re-enter the existing callback handler to strip the token.
  window.addEventListener("hashchange",()=>{
    const f=new URLSearchParams(location.hash.slice(1));
    if(f.has("access_token")||f.has("error"))location.reload();
  });
  const code = query.get("code");
  if (window.academyLocalProfile === "guest" &&
      (query.size || location.hash)) {
    if(popup)window.openAccess90(query.has("join"));
    else showAuthForm(query.has("join") && !location.hash);
  }
  el("retryLogin81").onclick=()=>location.reload();
  el("leave81").onclick=()=>clear();
  if (window.academyLocalProfile!=="guest") {
    el("credentials").hidden=true;
    info("Checking your account…");
  }
  if (!code && !fragment.has("access_token") && !fragment.has("error") && !query.has("error")) {
    (async () => {
      const saved = JSON.parse(sessionStorage.getItem(sessionKey) || "null");
      if (!saved?.access_token || !saved?.refresh_token) {
        if (window.academyLocalProfile !== "guest") clear();
        return;
      }
      session = saved;
      await access();
      let user;
      try{user=await api("/auth/v1/user");}
      catch(error){
        if(!error.expired||!session)throw error;
        await renewOnce();
        user=await api("/auth/v1/user");
      }
      if(user.id!==saved.user?.id)return clear();
      await connected({...session,user},null);
    })().catch(error => {
      if (error.expired || (error instanceof SyntaxError && !session)) return clear();
      resetAutoSync();
      const retry=el("retry81");
      retry.hidden=false;
      if (document.body.classList.contains("locked81")) {
        // A failed script can leave #account in a detached route fragment.
        window.dispatchEvent(new CustomEvent("startupFailed234",{detail:retry}));
      }
      info("Could not verify your account. Reconnect and try again.");
    });
  }
  if (
    query.has("account") ||
    code ||
    fragment.has("access_token") ||
    fragment.has("error") ||
    query.has("error")
  ) {
    history.replaceState(null, "", location.pathname + "?account=1");
    if (code) info("Completing sign-in…");
    if (code) {
      // Use the initiating tab or its short-lived, same-browser handoff.
      (async () => {
        const tab=JSON.parse(sessionStorage.getItem(key)||"null");
        const shared=pendingOAuth();
        const saved=tab?.until>Date.now()?tab:shared;
        if(!homeApp&&saved!==tab&&saved?.kind!=="email")throw Error();
        sessionStorage.removeItem(key);
        if (!saved?.verifier || !(saved.until>Date.now())) throw Error();
        if(shared?.verifier===saved.verifier)localStorage.removeItem(handoffKey);
        const value=await api("/auth/v1/token?grant_type=pkce", {
          auth_code:code,code_verifier:saved.verifier
        });
        if(!value.user?.id || value.user.is_anonymous)throw Error();
        claimMates(value.user.id,saved.moves||[]);
        if(saved.linking && saved.kind==="email"){
          await setLinkedPassword(value.access_token);
        }
        await connected(value,saved.persist===true);
      })().catch(() =>
        info(homeApp?"Sign-in could not return to this app. Try the email code option here.":"Could not complete sign-in here. For a confirmed email, sign in below. Otherwise retry in the original browser."),
      );
    } else if (fragment.has("error") || query.has("error")) {
      const conflict=(fragment.get("error_code")||query.get("error_code"))==="identity_already_exists";
      info(conflict?"Google is linked to an existing account. Choose Continue with Google here to sign in and save your medal.":"The link expired or sign-in was cancelled. Please try again.");
    } else if (fragment.has("access_token")) {
      info("This older link cannot complete sign-in. Request a fresh code below or use your password.");
      el("emailAccess109").open=true;
    }
  }
  const encode = (bytes) =>
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
  async function beginSignIn(kind){
    const verifier=encode(crypto.getRandomValues(new Uint8Array(48)));
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier));
    rememberVerifier(kind,verifier,false);
    return encode(new Uint8Array(digest));
  }
  function rememberVerifier(kind,verifier,linking){
    const persist=el("stay108")?.checked===true;
    const pending=JSON.stringify({kind,verifier,persist,linking,moves:pendingMates(),path:location.pathname,
      until:Date.now()+(kind==="email"?3600000:600000)});
    sessionStorage.setItem(key,pending);
    // Email confirmation can open a new tab. Share only the expiring PKCE
    // challenge state. The callback still honors saved.persist for the session.
    try{
      if(kind==="email"||(persist&&homeApp)){
        localStorage.setItem(handoffKey,pending);
        setTimeout(()=>{try{
          if(localStorage.getItem(handoffKey)===pending)localStorage.removeItem(handoffKey);
        }catch{}},kind==="email"?3600000:600000);
      }
      else localStorage.removeItem(handoffKey);
    }catch{/* Same-tab confirmation still works. */}
  }
  function setLinkedPassword(token){
    return new Promise(resolve=>{
      const dialog=document.createElement("dialog");
      dialog.id="setPassword291";
      dialog.setAttribute("aria-labelledby","setPasswordHeading291");
      dialog.innerHTML=`<h2 id="setPasswordHeading291">Email confirmed</h2>
        <form><label>Choose a password<input type="password" minlength="12" required autocomplete="new-password"></label>
        <p role="status">Use at least 12 characters.</p>
        <button class="primary">Save password</button><button type="button">Continue without a password</button></form>`;
      document.body.append(dialog);
      const form=dialog.querySelector("form"),note=dialog.querySelector("p");
      dialog.onclose=()=>{form.reset();dialog.remove();resolve()};
      dialog.querySelector('[type="button"]').onclick=()=>dialog.close();
      form.onsubmit=async event=>{
        event.preventDefault();
        const button=form.querySelector(".primary");
        if(button.disabled)return;
        button.disabled=true;
        try{
          const result=await fetch(project+"/auth/v1/user",{method:"PUT",redirect:"error",cache:"no-store",
            signal:AbortSignal.timeout(12000),headers:{apikey:publishable,Authorization:"Bearer "+token,"Content-Type":"application/json"},
            body:JSON.stringify({password:form.querySelector("input").value})});
          if(!result.ok)throw Error();
          dialog.close();
        }catch{
          note.textContent="Could not save that password. Try another or set one later in your account.";
          button.disabled=false;
        }
      };
      dialog.showModal();
    });
  }
  async function providers() {
    const { external } = await api("/auth/v1/settings");
    // Reveal each provider only when the live Auth project advertises it.
    for (const provider of ["google","apple"]) {
      if (external?.[provider] !== true || !el(provider)) continue;
      el(provider).hidden = false;
      action(provider, async () => {
        if (session) throw Error("Please sign out first.");
        if (!age.permit(provider)) return;
        loginRoute(true,pendingPage?"?go="+pendingPage:undefined);
        if(login.hidden)funnel240("submitted");
        if(provider==="google" && login.hidden && await activeGuest() &&
           await linkGuest("google",null,callback,rememberVerifier))return;
        const challenge=await beginSignIn(provider);
        const params = new URLSearchParams({
          provider,
          redirect_to: callback,
          code_challenge: challenge,
          code_challenge_method: "s256",
        });
        location.assign(project + "/auth/v1/authorize?" + params);
      });
    }
  }
  // Direct protected links show the sign-in form immediately. The landing
  // dialog requests provider settings on open and reuses the in-flight call.
  if(!popup && window.academyLocalProfile==="guest")loadProviders();
  window.addEventListener("online",()=>{if(!popup||popup.open)loadProviders()});
  window.addEventListener("visit", ({ detail }) => {
    if (detail === "account" && !session) loadProviders();
  });
  const email=el("email");
  const cooldowns=new Map();
  const countdown=document.createElement("span");
  send.append(countdown);
  let clock;
  function updateResend(){
    clearTimeout(clock);
    const now=Date.now();
    for(const [address,end] of cooldowns)if(end<=now)cooldowns.delete(address);
    const seconds=Math.ceil(((cooldowns.get(email.value.trim().toLowerCase())||0)-now)/1000);
    countdown.textContent=seconds>0?" ("+seconds+"s)":"";
    send.dataset.cooldown=String(seconds>0);
    if(seconds>0 || !el("signIn").disabled)send.disabled=seconds>0;
    if(cooldowns.size)clock=setTimeout(updateResend,1000);
  }
  email.addEventListener("input",()=>{
    el("code").value=codeStatus.textContent="";
    updateResend();
  });
  function checkedAddress(){
    if(session)throw Error("Sign out before changing accounts.");
    if(!email.value.trim() || !email.validity.valid)throw Error("Enter your account email above.");
    return email.value.trim();
  }
  action("sendCode", async () => {
    const address=checkedAddress(), normalized=address.toLowerCase();
    if(cooldowns.get(normalized)>Date.now())return;
    loginRoute(true,pendingPage?"?go="+pendingPage:undefined);
    codeStatus.textContent="Requesting sign-in email…";
    el("code").value="";
    try {
      await api("/auth/v1/otp?redirect_to="+encodeURIComponent(callback), {
        email:address, create_user:false,
        code_challenge:await beginSignIn("email"), code_challenge_method:"s256"
      });
    } catch(error) {
      if(error.status===429){
        cooldowns.set(normalized,Date.now()+60000);
        updateResend();
      }
      throw error;
    }
    cooldowns.set(normalized,Date.now()+60000);
    updateResend();
    if(email.value.trim()===address)
      codeStatus.textContent="Check your inbox and spam. Enter the newest code here. If you receive a link, open it in this same browser.";
  },codeStatus.id);
  action("signIn", async () => {
    const address=checkedAddress(), token=el("code").value.replace(/\s/g,"");
    if(!/^\d{6,10}$/.test(token))throw Error("Enter the numeric code from the newest email.");
    codeStatus.textContent="Verifying code…";
    const value=await api("/auth/v1/verify",{email:address,token,type:"email"});
    codeStatus.textContent=el("code").value="";
    await connected(value);
  },codeStatus.id);
  for (const [id, register] of [
    ["registerPlayer", true],
    ["passwordLogin", false],
  ]) {
    action(id, async () => {
      if (session) throw Error("Sign out before changing accounts.");
      if (register && !age.permit()) return;
      const linking=register && await activeGuest();
      if(register&&!linking&&el("playerPassword").closest(".passwordField").hidden){
        showAuthForm(true);
        throw Error("Enter a password to continue.");
      }
      const email = el("email").value.trim(),
        password = el("playerPassword").value;
      if (
        !el("email").checkValidity() ||
        !email ||
        (!linking && !password) ||
        (register && !linking && password.length < 12)
      )
        throw Error(
          "Use your email and a password of at least 12 characters for signup.",
        );
      loginRoute(true,pendingPage?"?go="+pendingPage:undefined);
      if(linking){
        if(!await linkGuest("email",email,callback,rememberVerifier))throw Error("Email linking unavailable. Sign in to an existing account.");
        el("playerPassword").value="";
        funnel240("submitted");
        showAuthForm(false);
        info("Open the confirmation email in this browser to set your password and keep your medal.");
        el("cloudInfo").focus();
        return;
      }
      const data = await api(
        register
          ? "/auth/v1/signup?redirect_to=" + encodeURIComponent(callback)
          : "/auth/v1/token?grant_type=password",
        register ? {email,password,code_challenge:await beginSignIn("email"),code_challenge_method:"s256"}
          : {email,password},
      );
      el("playerPassword").value = "";
      if(register)funnel240("submitted");
      if (data.access_token) return await connected(data);
      if (!register) throw Error("Sign-in failed. Please try again.");
      // loginRoute(true) preserved any invitation before the request. Replace
      // the registration entry without putting credentials in the URL or storage.
      if(!popup)history.replaceState(null, "", location.pathname + "?account=1");
      else if(query.has("join"))history.replaceState(null,"",location.pathname);
      showAuthForm(false);
      el("email").value = email;
      info("Open the confirmation email in this browser to continue. If it opens elsewhere, sign in here after confirming.");
      el("cloudInfo").focus();
    });
  }
} else
  info(
    "Sign-in is temporarily unavailable.",
  );

function bindMemberControls(){
  action(
    "backupout",
    () => {
      el("backup").value = JSON.stringify(snapshot());
      el("backupstatus").textContent = "Copy this backup somewhere private.";
    },
    "backupstatus",
  );
  action(
    "backupin",
    () => restore(JSON.parse(el("backup").value)),
    "backupstatus",
  );
  const recover = document.createElement("button");
  recover.id = "recover";
  recover.textContent = "Undo last restore";
  el("backupin").after(recover);
  action(
    "recover",
    () => {
      let data = localStorage.getItem("gm-recovery");
      if (!data) throw Error("No recovery copy.");
      restore(JSON.parse(data));
    },
    "backupstatus",
  );
  action("exportData", () => {
    let a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(snapshot())], { type: "application/json" }),
    );
    a.download = "academy-backup.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  if(homeApp&&el("keep109")){
    el("keep109").onclick=()=>{
      if(!session)return;
      cacheSession(session,true);
      sessionNotice();
      if(!el("keep109").hidden)el("deviceText109").textContent="This app could not save your sign-in. Check available storage and allow website data.";
    };
  }
  action("changePassword", async () => {
    if (!session) throw Error("Sign in with an email code first.");
    const password = el("newPassword").value;
    if (password.length < 12) throw Error("Use at least 12 characters.");
    await api("/auth/v1/user", { password }, "PUT");
    el("newPassword").value = "";
    info("Password updated.");
  });
  action("pushData", async () => {
    if (syncing) throw Error("Automatic save in progress. Try again.");
    if (remote === undefined) {
      await refresh();
      return;
    }
    if (!session) throw Error("Sign in first.");
    if (remote && pristine(validate(snapshot())) && !pristine(validate(remote.payload)))
      throw Error("Upload stopped. This device is empty and the cloud contains progress. Export a backup before restoring.");
    if (
      !confirm(
        "Upload local training data to " +
          session.user.email +
          "? This replaces the displayed cloud revision.",
      )
    )
      return;
    resetAutoSync();
    const expected = remote?.revision || 0;
    try {
      await api("/rest/v1/rpc/save_academy_v81", {
        expected,
        snapshot: validate(snapshot()),
      });
    } catch {
      await refresh();
      throw Error(
        "Upload could not be confirmed. Check the refreshed revision. Export local data before choosing a copy.",
      );
    }
    await refresh();
    localStorage.setItem("gm-sync-owner", session.user.id);
    await enableAutoSync();
    if (syncBase !== null) info("Cloud copy saved. Automatic saving enabled.");
  });
  action("pullData", async () => {
    if (syncing) throw Error("Automatic save in progress. Try again.");
    resetAutoSync();
    await refresh();
    if (!remote) throw Error("No cloud copy.");
    restore(remote.payload, session.user.id);
  });
  action("logout", async () => {
    if (syncing) throw Error("Saving progress. Try signing out again in a moment.");
    await autoSave();
    try {
      await window.academyPushLogout118?.();
      await api("/auth/v1/logout?scope=local", {});
    } finally {
      clear();
    }
  });
  action("erase", async () => {
    if (
      prompt(
        "Permanently delete cloud progress and account? Enter your email to confirm.",
      ) === session.user.email
    ) {
      await api("/rest/v1/rpc/delete_academy_account", {});
      await window.academyPushLogout118?.(false);
      clear();
      info("Cloud account deleted. Local data retained.");
    }
  });
  bindEyes(el("sync"));
}
bindEyes(el("credentials"));
function bindEyes(root){
  for (const button of root.querySelectorAll(".eyeToggle")) {
    const field = el(button.getAttribute("aria-controls"));
    function reveal(show) {
      field.type = show ? "text" : "password";
      button.setAttribute("aria-label", show ? "Hide password" : "Show password");
    }
    button.onclick = () => reveal(field.type === "password");
    const mask = () => reveal(false);
    document.addEventListener("visibilitychange", mask);
    window.addEventListener("visit", mask);
    window.addEventListener("pagehide", mask);
    el("cloud").addEventListener(
      "click",
      (event) => {
        if (event.target.closest("button:not(.eyeToggle)")) mask();
      },
      true,
    );
  }
}

// Use the existing session writer so a successful challenge rotates both credentials.
export async function beginLearningFactor(){
  if(!signedIn())throw Error('Sign in first.');
  const user=await api('/auth/v1/user');
  if(user.id!==session?.user.id)throw Error('Account changed.');
  const verified=user.factors?.find(f=>f.factor_type==='totp'&&f.status==='verified');
  if(verified)return {id:verified.id};
  const factor=await api('/auth/v1/factors',{factor_type:'totp',issuer:'GM Academy',friendly_name:'Academy '+Date.now()});
  // Generate from the same enrollment key shown manually. Never transmit the URI.
  const {secret,uri,qr_code}=factor.totp;
  let qr=null;
  try{
    let value='otpauth://totp/GM%20Academy:'+encodeURIComponent(user.email||user.id)+'?secret='+encodeURIComponent(secret)+'&issuer=GM%20Academy';
    if(typeof uri==='string'&&uri.startsWith('otpauth://totp/')&&new URL(uri).searchParams.get('secret')===secret)value=uri;
    const {enrollmentImage}=await import('./assets/auth-qr249.js');
    qr=enrollmentImage(value);
  }catch{
    // Supabase SVG may include an XML declaration and generator comments.
    const svg=String(qr_code||'').trim();
    const start=svg.search(/<svg[\s>]/i);
    if(start>=0)qr='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.slice(start));
  }
  return {id:factor.id,secret,qr};
}
export async function verifyLearningFactor(id,code){
  const uid=session?.user.id;
  if(!uid||!/^\d{6}$/.test(code))throw Error('Enter a six-digit code.');
  const base='/auth/v1/factors/'+encodeURIComponent(id);
  const challenge=await api(base+'/challenge',{});
  const value=await api(base+'/verify',{challenge_id:challenge.id,code});
  if(!value?.access_token||!value.refresh_token||uid!==session?.user.id||value.user?.id!==uid)
    throw Error('Sign in again to confirm this account.');
  session=value;
  cacheSession(value);
  window.dispatchEvent(new Event('learningVerified'));
}
