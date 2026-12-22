import { project, publishable } from "./config.js?v=warm1";

const dialog = document.getElementById("access90");
const title = document.getElementById("authTitle90");
const notice = dialog.querySelector(".betaNotice");
const info = document.getElementById("betaInfo");
const credentials = document.getElementById("credentials");
let timer, request;

function active() {
  return dialog.open && title.dataset.t === "register" && !document.hidden &&
    credentials.classList.contains("betaNoticeAllowed131");
}
function stop() {
  clearTimeout(timer);
  request?.abort();
  request = null;
  notice.hidden = true;
}
async function refresh() {
  clearTimeout(timer);
  if (!active()) return stop();
  if (request) return;
  const controller = request = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(project + "/rest/v1/rpc/academy_beta_status100", {
      method:"POST", redirect:"error", cache:"no-store", signal:controller.signal,
      headers:{apikey:publishable,"Content-Type":"application/json"}, body:"{}"
    });
    if (!response.ok) throw Error();
    const {state} = await response.json();
    if (request !== controller || !active()) return;
    if (state !== "open" && state !== "closed") {
      notice.hidden = true;
      return;
    }
    const key = state === "open" ? "betaHow" : "betaClosed";
    info.dataset.t = key;
    const message = window.publicLocale90.t(key);
    if (info.textContent !== message) info.textContent = message;
    notice.hidden = false;
  } catch {
    if (request === controller) notice.hidden = true;
  } finally {
    clearTimeout(deadline);
    if (request === controller) {
      request = null;
      if (active()) timer = setTimeout(refresh, 15000);
    }
  }
}
const observer = new MutationObserver(refresh);
observer.observe(dialog, {attributes:true, attributeFilter:["open"]});
observer.observe(title, {attributes:true, attributeFilter:["data-t"]});
observer.observe(credentials, {attributes:true, attributeFilter:["class"]});
document.addEventListener("visibilitychange", refresh);
window.addEventListener("focus", refresh);
window.addEventListener("online", refresh);
window.addEventListener("pagehide", stop);
window.addEventListener("pageshow", refresh);
refresh();
