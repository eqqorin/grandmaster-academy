import { project, publishable } from "./config.js?v=warm1";

const dialog = document.getElementById("access90");
const title = document.getElementById("authTitle90");
const notice = dialog.querySelector(".betaNotice");
const count = document.getElementById("betaCount");
const info = document.getElementById("betaInfo");
let timer, request;

function active() {
  return dialog.open && title.dataset.t === "register" && !document.hidden;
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
    const {state, capacity, accepted, remaining} = await response.json();
    if (request !== controller || !active()) return;
    if (!["open","closed"].includes(state) || !Number.isInteger(capacity) ||
        !Number.isInteger(accepted) || accepted < 0 || remaining !== capacity-accepted || remaining < 1) {
      notice.hidden = true;
      return;
    }
    const label = remaining + " / " + capacity;
    if (count.textContent !== label) count.textContent = label;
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
document.addEventListener("visibilitychange", refresh);
window.addEventListener("focus", refresh);
window.addEventListener("online", refresh);
window.addEventListener("pagehide", stop);
window.addEventListener("pageshow", refresh);
refresh();
