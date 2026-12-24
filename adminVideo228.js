const names = {mate:"Mate", tactic:"Tactic", elo:"Guess the Elo", lesson:"Lesson"};

export async function showVideos(root, rpc, token) {
  import("./admin240.js").then(m=>m.experiments(root,rpc,token)).catch(()=>{});
  const block = document.createElement("section");
  block.className = "statBlock116";
  root.append(block);
  const add = (parent, tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  add(block,"h3","Video visits and sign-ups");
  const status = add(block,"p","Loading video results…");
  let rows;
  try {
    rows = await rpc("academy_video_report228",{},token);
    if (!Array.isArray(rows)) throw Error();
  } catch {
    status.textContent = "Video results unavailable. Refresh to try again.";
    return;
  }
  if (!block.isConnected) return;
  status.textContent = "Last 90 days · Pacific release times. One browser per video. Verified new accounts credit the last tagged visit within 7 days.";
  if (!rows.length) {
    add(block,"p","No tagged YouTube or TikTok visits yet.");
    return;
  }
  const box = add(block,"div","");
  box.style.overflowX = "auto";
  box.tabIndex = 0;
  const table = add(box,"table","");
  table.style.cssText = "width:100%;text-align:left;font-variant-numeric:tabular-nums";
  const head = table.createTHead().insertRow();
  for (const label of ["Video","Visitors","Sign-ups","Rate"]) add(head,"th",label).scope="col";
  const body = table.createTBody();
  for (const {platform,tag,visitors,signups} of rows) {
    const [date,hour,kind] = tag.split("_");
    const tr = body.insertRow();
    const title = add(tr,"th",platform==="youtube"?"YouTube":"TikTok");
    title.scope="row";
    add(title,"div",date.slice(0,4)+"-"+date.slice(4,6)+"-"+date.slice(6)+" · "+hour+":00 · "+names[kind]);
    for (const value of [visitors,signups,(100*signups/visitors).toFixed(1)+"%"]) add(tr,"td",value);
  }
}
