import {flag} from "./gallery.js?v=94";
import {formatClock} from "./clocks.js?v=94";

const local = new Intl.DateTimeFormat(undefined,{
  year:"numeric",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"
});
function node(tag,text="",cls="") {
  const el=document.createElement(tag);
  el.className=cls;
  el.textContent=text;
  return el;
}
function seat(name,white,code,profile=false) {
  const line=node(profile?"button":"span",name,"seat80 "+(white?"white80":"black80"));
  if(profile){line.type="button";line.dataset.opponent88=name;}
  line.prepend(flag(code));
  line.title=(white?"White":"Black")+" · "+name;
  line.setAttribute("aria-label",line.title+(profile?" · View stats":""));
  return line;
}
// No extra per-row API calls. A missing identity stays anonymous.
export function historyRow(row,name,game) {
  const button=node("div","","history80");
  const isWhite=row.id ? row.white : row.side==="w";
  const free=!row.id && row.name==="Practice";
  const self=free ? (isWhite?"White":"Black") : name || "You";
  const other=free ? (isWhite?"Black":"White") : row.opponent || game?.name?.replace(/^vs /,"") || "Guest";
  const players=node("span","","pair80");
  const mine=seat(self,isWhite), opponent=seat(other,!isWhite,row.opponentCode,!!(row.id&&row.opponent));
  if(!free && name) mine.dataset.homePlayer=name;
  if(isWhite) players.append(mine,opponent);
  else players.append(opponent,mine);
  const result = free ? row.result : row.result==="1/2-1/2" ? "Draw" :
    ["1-0","0-1"].includes(row.result) ? (isWhite === (row.result==="1-0") ? "Win" : "Loss") : "Ended";
  const meta=node("span","","meta80");
  const date=new Date(row.stamp);
  if(row.stamp && Number.isFinite(date.getTime())) {
    const time=node("time",local.format(date));
    time.dateTime=date.toISOString();
    time.title=date.toLocaleString();
    meta.append(time);
  }
  const clock=row.seconds>0 ? formatClock(row.seconds,row.inc) : row.id ? "" : "Practice";
  meta.append(node("small",[clock,row.reason].filter(Boolean).join(" · ")));
  const open=node("button","","historyOpen88");
  open.type="button";
  open.setAttribute("aria-label","Review "+self+" vs "+other+" · "+result+" · "+meta.textContent);
  button.append(open,node("b",result,"outcome79 "+(free?"":result)),players,meta,node("i","›"));
  button.title="Open game · "+row.result;
  return button;
}

// Reuse the current page's batch lookup. Ignore replies for a previous account.
export function showMyFlag(root,name,code) {
  for(const slot of root.querySelectorAll("[data-home-player]")) {
    if(slot.dataset.homePlayer!==name) continue;
    slot.querySelector(".flag80")?.remove();
    slot.prepend(flag(code));
  }
}
