// This module also runs before account.js on landing pages. Keep it free of
// eager imports: the signed-in gallery and its RPC helper need the app shell.
const inviteKey = "gm-invite115";
const day = 86400000;
const clean = value => String(value || "").trim().replace(/[\s-]/g,"").toUpperCase();
const valid = code => /^[0-9A-F]{12}$/.test(code);
const player = () => window.academyLocalProfile;
const member = () => !!player() && player() !== "guest";
const receiptKey = () => inviteKey + ":" + player();
let submitting = "", flight, initialized = false, failed = "", renderId = 0;
function remember(key,code) {
  for (const storage of ["sessionStorage","localStorage"]) {
    try {
      if (code) window[storage].setItem(key,JSON.stringify({code,until:Date.now()+day}));
      else window[storage].removeItem(key);
    } catch {}
  }
}
function pending(key) {
  for (const storage of ["sessionStorage","localStorage"]) {
    try {
      const ref = JSON.parse(window[storage].getItem(key) || "null");
      if (ref && valid(ref.code) && ref.until>Date.now()) return ref.code;
      if (ref) window[storage].removeItem(key);
    } catch {}
  }
  return "";
}
function captureInvitation() {
  const url = new URL(location.href);
  if (!url.searchParams.has("ref")) return;
  const code = clean(url.searchParams.get("ref"));
  if (valid(code) && !member()) remember(inviteKey,code);
  // Preserve the join route, deep links, OAuth parameters and verification hash.
  url.searchParams.delete("ref");
  history.replaceState(history.state,"",url.pathname+url.search+url.hash);
}
function node(parent,tag,cls,text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  if (tag === "button") n.type = "button";
  parent.append(n);
  return n;
}
function codeInput(parent,id) {
  const input = node(parent,"input");
  input.id=id;
  input.autocomplete="off";
  input.autocapitalize="characters";
  input.spellcheck=false;
  input.placeholder="12-character code";
  input.maxLength=16;
  return input;
}
function installEntry() {
  const form = document.getElementById("profile81");
  if (!form || document.getElementById("referralCode115")) return;
  const box = document.createElement("details");
  box.className="refEntry115";
  node(box,"summary","","Invite code (optional)");
  const input=codeInput(box,"referralCode115");
  input.setAttribute("aria-label","Invite code (optional)");
  input.defaultValue=pending(inviteKey);
  box.open=!!input.value;
  const hint=node(box,"small");
  function check() {
    const code=clean(input.value);
    hint.textContent = code && !valid(code)
      ? "Check the code or leave it blank to continue without an invite."
      : "Your inviter gets credit after you play. Clear this field to skip.";
  }
  input.oninput=check;
  check();
  form.querySelector("#setupStatus81").before(box);
  // Bind only a submitted first-profile code to this identity. Signing into an
  // existing account on the same device never automatically claims a link.
  form.addEventListener("submit",()=>{
    if (!member()) return;
    const code=clean(input.value);
    submitting=valid(code) ? code : "";
    remember(receiptKey(),submitting);
    if (pending(inviteKey)===input.defaultValue) remember(inviteKey,"");
  },true);
}
captureInvitation();
window.addEventListener("profileSetup",installEntry);

async function request(op,payload={}) {
  const {rpc} = await import("./gallery.js?v=123");
  return rpc("academy_referral115",{op,payload});
}
function feedback(error) {
  if (error==="slow") return "Too many attempts. Please try again later.";
  if (error==="invalid") return "Enter the 12-character invite code.";
  return "This code isn’t eligible. It must have been issued before your account was created.";
}
function redeem() {
  if (!member()) return;
  if (flight) return flight;
  const key=receiptKey(),code=submitting || pending(key);
  if (!code) return;
  flight=request("claim",{code}).then(data=>{
    failed=data?.error ? feedback(data.error) : "";
    if (data?.claimed || data?.error==="unavailable" || data?.error==="invalid") {
      submitting="";
      remember(key,"");
    }
  }).catch(()=>{
    failed="Couldn’t confirm your invite yet. Reconnect to try again.";
  }).finally(()=>{flight=null;});
  return flight;
}
export function initReferral115() {
  if (initialized) return;
  initialized=true;
  window.addEventListener("academyReady",redeem,{once:true});
  window.addEventListener("online",redeem);
  window.addEventListener("identityChanged",()=>{
    renderId++;
    submitting=failed="";
  });
}
function sharing(card,data) {
  node(card,"h3","","Invite a chess friend");
  node(card,"p","","Send your link before they sign up. They can use it to join or enter your code during their first 24 hours.");
  const url=new URL("./",location.origin+location.pathname);
  url.searchParams.set("join","1");
  url.searchParams.set("ref",data.code);
  const link=node(card,"input","refLink115");
  link.readOnly=true;
  link.value=url.href;
  link.setAttribute("aria-label","Personal invitation link");
  link.onclick=()=>link.select();
  const message="Join me for a game of chess at Grandmaster Academy!";
  const preview=node(card,"details","refManual115");
  node(preview,"summary","","Preview invitation");
  node(preview,"p","",message);
  node(preview,"small","refHint115","Sharing includes the personal link above. Your friend can remove the code before joining. Only share it with someone who wants an invitation.");
  const actions=node(card,"div","refActions115");
  const copy=node(actions,"button","primary","Copy link");
  const key=node(card,"div","refCode115");
  node(key,"span","","Invite code");
  const code=node(key,"code","",data.code);
  const copyCode=node(key,"button","","Copy code");
  const status=node(card,"small","refHint115");
  status.setAttribute("role","status");
  async function copyValue(value,label,select) {
    try {
      await navigator.clipboard.writeText(value);
      status.textContent=label+" copied.";
    } catch {
      select();
      status.textContent=label+" selected. Use Copy on your device.";
    }
  }
  copy.onclick=()=>copyValue(link.value,"Link",()=>{link.focus();link.select();});
  copyCode.onclick=()=>copyValue(data.code,"Code",()=>{
    const range=document.createRange();
    range.selectNodeContents(code);
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  if (navigator.share) {
    const share=node(actions,"button","","Share");
    share.onclick=async()=>{
      try {
        await navigator.share({title:"Grandmaster Academy",text:message,url:url.href});
      } catch (error) {
        if (error.name!=="AbortError") status.textContent="Sharing is unavailable. Copy the link instead.";
      }
    };
  }
}
function milestones(card,data) {
  node(card,"h3","","Your invitations");
  const numbers=node(card,"div","refStats115");
  for(const [label,count] of [["Qualified",data.qualified],["Pending",data.pending]]) {
    const block=node(numbers,"div");
    node(block,"strong","",count.toLocaleString());
    node(block,"span","",label);
  }
  if (data.pending>0) node(card,"p","refHint115","Pending means the code is linked and a qualifying game has not been confirmed. Account verification and a public match are required. Practice and lesson activity stay separate.");
  if (data.qualified>0) node(card,"p","refHint115","Qualified invitations have a confirmed public game. Refresh after play to check for updates.");
}
function manual(parent,reload) {
  const box=node(parent,"details","refManual115");
  node(box,"summary","","Have an invite code?");
  box.open=!!failed;
  node(box,"p","","Use a code issued before you joined. You can link one inviter during your first 24 hours. This choice is permanent.");
  const line=node(box,"form","refActions115");
  const input=codeInput(line,"applyReferral115");
  input.setAttribute("aria-label","Invite code");
  const apply=node(line,"button","primary","Apply code");
  apply.type="submit";
  const hint=node(box,"small","refHint115",failed);
  hint.setAttribute("role","status");
  line.onsubmit=async event=>{
    event.preventDefault();
    if (apply.disabled) return;
    const code=clean(input.value);
    if (!valid(code)) {hint.textContent=feedback("invalid");return;}
    apply.disabled=true;
    hint.textContent="Checking invite…";
    try {
      const data=await request("claim",{code});
      if (data?.claimed) {
        remember(receiptKey(),"");
        submitting=failed="";
        reload(data);
      } else hint.textContent=feedback(data?.error);
    } catch { hint.textContent="Couldn’t confirm the code. Check your connection and retry."; }
    finally { apply.disabled=false; }
  };
}
export async function mountReferral115(root) {
  initReferral115();
  const ticket=++renderId;
  const reload=()=>mountReferral115(root);
  root.replaceChildren();
  const panel=node(root,"div","referrals115");
  const current=()=>ticket===renderId && panel.parentElement===root;
  if (!member()) {node(panel,"p","","Sign in to view invitations.");return;}
  const loading=node(panel,"p","","Loading invitations…");
  function draw(data) {
    if (!current()) return;
    panel.replaceChildren();
    const grid=node(panel,"div","refGrid115");
    sharing(node(grid,"section","refCard115"),data);
    milestones(node(grid,"section","refCard115"),data);
    const rules=node(panel,"section","refRules115");
    node(rules,"strong","","What counts?");
    node(rules,"p","","A new, verified player must finish a public matchmaking game against someone other than their inviter after applying the code. Each player must make at least five moves unless the game ends in checkmate. Private games and rematches don’t count.");
    if (data.claimed) node(rules,"p","refLinked115",data.credited?"Your invite has qualified.":"Invite linked. Your next qualifying game will count.");
    else if (data.canClaim) manual(panel,draw);
    const refresh=node(panel,"button","refRefresh115","Refresh invitations");
    refresh.onclick=reload;
  }
  try {
    await redeem();
    if (!current()) return;
    const data=await request("status");
    if (!current()) return;
    if (!valid(data?.code)) {
      loading.textContent=data?.error==="slow"?feedback("slow"):"Invitations are unavailable right now.";
      node(panel,"button","","Retry").onclick=reload;
      return;
    }
    draw(data);
  } catch {
    if (!current()) return;
    loading.textContent="Couldn’t load invitations. Check your connection.";
    node(panel,"button","","Retry").onclick=reload;
  }
}
