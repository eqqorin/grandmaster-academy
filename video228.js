import { enabled } from "./signals125.js?v=125";
import { project, publishable } from "./config.js?v=warm1";

const key = "gm-video228";
const week = 7 * 86400000;

export function videoTag(params) {
  const platform = params.get("utm_source"), tag = params.get("utm_content");
  if (!["youtube","tiktok"].includes(platform) ||
      params.get("utm_campaign") !== "academy_chess" ||
      params.get("utm_medium") !== "organic_social" ||
      !/^20\d{6}_(08_mate|12_tactic|16_elo|06_lesson)$/.test(tag) ||
      (platform === "tiktok" && tag.endsWith("lesson"))) return null;
  return {platform, tag};
}

async function send(action, data, token) {
  const response = await fetch(project + "/rest/v1/rpc/academy_video_" + action + "228", {
    method:"POST", cache:"no-store", redirect:"error", keepalive:true,
    headers:{apikey:publishable, "Content-Type":"application/json",
      ...(token ? {Authorization:"Bearer " + token} : {})},
    body:JSON.stringify(data)
  });
  return response.ok;
}

function read() {
  const value = JSON.parse(localStorage.getItem(key) || "null");
  if (value && (!enabled() || Date.now() >= value.until)) {
    localStorage.removeItem(key);
    return null;
  }
  return value;
}

async function visit() {
  if (!enabled()) { localStorage.removeItem(key); localStorage.removeItem(key+"-ids"); return; }
  const current = read();
  const data = videoTag(new URLSearchParams(location.search));
  if (!enabled() || !data) return;
  const ids = JSON.parse(localStorage.getItem(key+"-ids") || "{}");
  const id = data.platform + "_" + data.tag;
  for (const k of Object.keys(ids)) if (ids[k].until <= Date.now()) delete ids[k];
  ids[id] ??= {value:crypto.randomUUID(),until:Date.now()+week};
  data.browser_id = ids[id].value;
  localStorage.setItem(key+"-ids",JSON.stringify(ids));
  const same = current?.data.platform === data.platform && current?.data.tag === data.tag;
  localStorage.setItem(key, JSON.stringify({data, until:same ? current.until : Date.now()+week}));
  await send("visit", data);
}

const pending = visit().catch(()=>{});
export async function creditVideo(token) {
  await pending;
  const current = read();
  if (!current || !token || !enabled()) return;
  if (await send("signup", current.data, token) &&
      JSON.stringify(current) === localStorage.getItem(key)) localStorage.removeItem(key);
}
