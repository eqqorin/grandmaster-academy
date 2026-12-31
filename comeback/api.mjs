import { project, publishable } from "/config.js?v=warm1";
export async function request(path, body) {
  const res = await fetch(project + path, {
    method: body ? "POST" : "GET",
    headers: {
      apikey: publishable,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!res.ok) throw Error("Challenge unavailable");
  const text=await res.text();
  return text ? JSON.parse(text) : null;
}
export const rpc = (name, args) => request("/rest/v1/rpc/" + name, args);
export function url(c) {
  const key = c.is_daily
    ? ((Math.floor(Date.parse(c.daily_date + "T00:00:00Z") / 86400000) -
        10957) %
        7) +
      "/"
    : "";
  return "https://gmacademy.app/comeback/" + key + "?id=" + c.id;
}
export async function load() {
  const id =
    new URLSearchParams(location.search).get("id") ??
    (await rpc("daily_comeback", {}));
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) throw Error();
  const [c] = await request(
    "/rest/v1/comeback_challenges?select=id,fen,player_color,eval_cp,opening_name,title,survival_probability,is_daily,daily_date,saves_count,attempts_count&id=eq." +
      id,
  );
  if (!c) throw Error();
  return c;
}
