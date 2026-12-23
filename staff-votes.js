import { request } from "./online.js?v=125";
export function votes(){
  const el=id=>document.getElementById(id+"67");
  async function metrics() {
    const admin = document.getElementById("adminPanel"),
      output = el("metric");
    if (
      !admin.open ||
      admin.hidden ||
      !document.getElementById("pickMetrics").open
    )
      return;
    output.textContent = "Loading…";
    try {
      const s = await request("pick", { task: "insights" });
      if (!admin.open || admin.hidden || !Number.isInteger(s.participants))
        throw Error();
      output.textContent =
        "Last 7 complete UTC days · " +
        s.participants +
        " voters, " +
        s.ballots +
        " votes. " +
        s.repeat +
        " voted on multiple days. " +
        s.returning +
        " also voted the week before. Only voluntary votes are counted.";
    } catch {
      output.textContent = admin.hidden ? "" : "Participation data unavailable.";
    }
  }
  el("refresh").onclick = metrics;
  document.getElementById("pickMetrics").ontoggle = metrics;
}
